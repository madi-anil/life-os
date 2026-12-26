import { Router } from 'express';
import {
  PAGE_SIZE,
  commandRequestSchema,
  minutesNowInTz,
  minutesToTime,
  normalizeTimeString,
  planDayRequestSchema,
  taskCreateSchema,
  taskQuerySchema,
  taskScheduleUpdateSchema,
  taskStatusSchema,
  taskUpdateSchema,
  timeToMinutes,
  todayInTz,
  uuidSchema,
} from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';
import { matchTasksByQuery, parseCommand } from '../services/commandParser.js';
import { findScheduleOverlaps, planDay } from '../services/planDay.js';
import {
  assertValidStatusTransition,
  assertWipLimit,
  getAllowedNextStatuses,
} from '../services/taskRules.js';

function formatTask(row) {
  return {
    id: row.id,
    ick_id: row.ick_id,
    goal_id: row.goal_id,
    title: row.title,
    on_board: row.on_board,
    status: row.status,
    task_date: row.task_date,
    start_time: normalizeTimeString(row.start_time),
    end_time: normalizeTimeString(row.end_time),
    duration_min: row.duration_min,
    energy_level: row.energy_level,
    created_at: row.created_at,
    updated_at: row.updated_at,
    allowed_moves: getAllowedNextStatuses(row.status, row.on_board),
  };
}

function encodeCursor(createdAt, id) {
  const ts = createdAt instanceof Date ? createdAt.toISOString() : String(createdAt);
  return Buffer.from(JSON.stringify({ ts, id }), 'utf8').toString('base64url');
}

function decodeCursor(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (typeof parsed?.ts === 'string' && typeof parsed?.id === 'string') {
      uuidSchema.parse(parsed.id);
      const d = new Date(parsed.ts);
      if (Number.isNaN(d.getTime())) return null;
      return { ts: d.toISOString(), id: parsed.id };
    }
    return null;
  } catch {
    return null;
  }
}

async function ensureIckOwnedByUser(queryable, userId, ickId) {
  if (!ickId) return;
  const { rows } = await queryable.query(
    'SELECT id FROM ick_items WHERE id = $1 AND user_id = $2',
    [ickId, userId],
  );
  if (!rows[0]) {
    throw new AppError(404, 'Linked ick item not found');
  }
}

async function ensureGoalOwnedByUser(queryable, userId, goalId) {
  if (!goalId) return;
  const { rows } = await queryable.query('SELECT id FROM goals WHERE id = $1 AND user_id = $2', [
    goalId,
    userId,
  ]);
  if (!rows[0]) {
    throw new AppError(404, 'Linked goal not found');
  }
}

function escapeLikePattern(text) {
  return String(text).replace(/[\\%_]/g, '\\$&');
}

function computeAutoEndTime(startTime, durationMin, fieldPath = null) {
  const startMins = timeToMinutes(startTime);
  if (startMins >= 24 * 60 - 1) {
    const msg = 'Start time must be before 23:59';
    throw fieldPath
      ? new AppError(400, 'Validation failed', { [fieldPath]: msg })
      : new AppError(400, msg);
  }
  const endMins = startMins + (durationMin || 30);
  return endMins < 24 * 60 ? minutesToTime(endMins) : '23:59';
}

const TASK_COLS = `id, ick_id, goal_id, title, on_board, status, task_date, start_time, end_time,
                   duration_min, energy_level, created_at, updated_at`;

export function createTasksRouter({ pool, config, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/board', async (req, res) => {
    const userId = req.user.id;
    const [openRes, doneRes, countsRes, mountainRes] = await Promise.all([
      pool.query(
        `SELECT ${TASK_COLS}
         FROM tasks
         WHERE user_id = $1 AND on_board = true AND status IN ('TODO', 'IN_PROGRESS')
         ORDER BY updated_at DESC, id DESC`,
        [userId],
      ),
      pool.query(
        `SELECT ${TASK_COLS}
         FROM tasks
         WHERE user_id = $1 AND on_board = true AND status = 'DONE'
         ORDER BY updated_at DESC, id DESC
         LIMIT $2`,
        [userId, PAGE_SIZE],
      ),
      pool.query(
        `SELECT status, COUNT(*)::int AS count
         FROM tasks
         WHERE user_id = $1 AND on_board = true
         GROUP BY status`,
        [userId],
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'DONE')::int AS done
         FROM tasks
         WHERE user_id = $1 AND ick_id IS NOT NULL`,
        [userId],
      ),
    ]);

    const counts = { TODO: 0, IN_PROGRESS: 0, DONE: 0 };
    for (const row of countsRes.rows) {
      counts[row.status] = row.count;
    }

    const openTasks = openRes.rows.map(formatTask);
    const doneTasks = doneRes.rows.map(formatTask);
    const linkedTotal = mountainRes.rows[0]?.total || 0;
    const linkedDone = mountainRes.rows[0]?.done || 0;
    const percent = linkedTotal === 0 ? 0 : Math.round((linkedDone / linkedTotal) * 100);

    return res.json({
      columns: {
        TODO: openTasks.filter((t) => t.status === 'TODO'),
        IN_PROGRESS: openTasks.filter((t) => t.status === 'IN_PROGRESS'),
        DONE: doneTasks,
      },
      counts,
      hasMoreDone: counts.DONE > doneTasks.length,
      mountain: { linkedDone, linkedTotal, percent },
    });
  });

  router.get('/', async (req, res) => {
    const query = validate(taskQuerySchema, req.query);
    const conditions = ['user_id = $1'];
    const values = [req.user.id];
    let idx = 2;

    if (query.date === 'inbox') {
      conditions.push('task_date IS NULL');
    } else if (query.date && query.date !== 'all') {
      conditions.push(`task_date = $${idx++}::date`);
      values.push(query.date);
    } else {
      if (query.from) {
        conditions.push(`task_date >= $${idx++}::date`);
        values.push(query.from);
      }
      if (query.to) {
        conditions.push(`task_date <= $${idx++}::date`);
        values.push(query.to);
      }
    }

    if (query.before) {
      conditions.push(`task_date IS NOT NULL AND task_date < $${idx++}::date`);
      values.push(query.before);
    }

    if (query.openOnly === true) {
      conditions.push(`status <> 'DONE'`);
    }

    if (query.q) {
      conditions.push(`title ILIKE $${idx++} ESCAPE '\\'`);
      values.push(`%${escapeLikePattern(query.q)}%`);
    }

    if (query.cursor) {
      const cursor = decodeCursor(query.cursor);
      if (!cursor) {
        throw new AppError(400, 'Invalid cursor');
      }
      conditions.push(`(created_at, id) < ($${idx++}::timestamptz, $${idx++}::uuid)`);
      values.push(cursor.ts, cursor.id);
    }

    values.push(query.limit + 1);
    const { rows } = await pool.query(
      `SELECT ${TASK_COLS}
       FROM tasks
       WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC, id DESC
       LIMIT $${idx}`,
      values,
    );

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore
      ? encodeCursor(pageRows[pageRows.length - 1].created_at, pageRows[pageRows.length - 1].id)
      : null;

    return res.json({
      tasks: pageRows.map(formatTask),
      nextCursor,
    });
  });

  router.post('/', async (req, res) => {
    const body = validate(taskCreateSchema, req.body);
    await ensureIckOwnedByUser(pool, req.user.id, body.ick_id);
    await ensureGoalOwnedByUser(pool, req.user.id, body.goal_id);

    let computedEnd = body.end_time ?? null;
    if (body.start_time && !computedEnd) {
      computedEnd = computeAutoEndTime(body.start_time, body.duration_min, 'start_time');
    }

    const params = [
      req.user.id,
      body.ick_id ?? null,
      body.goal_id ?? null,
      body.title,
      body.on_board,
      body.task_date ?? null,
      body.start_time ?? null,
      computedEnd,
      body.duration_min,
      body.energy_level,
    ];

    let row;
    if (body.id) {
      // Safe idempotent retry with client-supplied UUID.
      await pool.query(
        `INSERT INTO tasks (id, user_id, ick_id, goal_id, title, on_board, task_date, start_time, end_time, duration_min, energy_level)
         VALUES ($11, $1, $2, $3, $4, $5, $6::date, $7::time, $8::time, $9, $10)
         ON CONFLICT (id) DO NOTHING`,
        [...params, body.id],
      );
      const found = await pool.query(
        `SELECT ${TASK_COLS} FROM tasks WHERE id = $1 AND user_id = $2`,
        [body.id, req.user.id],
      );
      if (!found.rows[0]) {
        throw new AppError(404, 'Task not found');
      }
      row = found.rows[0];
    } else {
      const inserted = await pool.query(
        `INSERT INTO tasks (user_id, ick_id, goal_id, title, on_board, task_date, start_time, end_time, duration_min, energy_level)
         VALUES ($1, $2, $3, $4, $5, $6::date, $7::time, $8::time, $9, $10)
         RETURNING ${TASK_COLS}`,
        params,
      );
      row = inserted.rows[0];
    }

    return res.status(201).json({ task: formatTask(row) });
  });

  router.put('/schedule', async (req, res) => {
    const body = validate(taskScheduleUpdateSchema, req.body);

    const updated = await withTransaction(pool, async (client) => {
      // Serialize concurrent schedule updates per user so overlap checks remain atomic.
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);

      const ids = body.updates.map((u) => u.id);
      const existingRes = await client.query(
        `SELECT id, title, status, task_date, start_time, end_time
         FROM tasks
         WHERE user_id = $1 AND id = ANY($2::uuid[])`,
        [req.user.id, ids],
      );
      if (existingRes.rows.length !== new Set(ids).size) {
        throw new AppError(404, 'One or more tasks were not found');
      }

      const existingById = new Map(existingRes.rows.map((r) => [r.id, r]));
      const updatesById = new Map(body.updates.map((u) => [u.id, u]));
      const affectedDates = new Set();
      for (const row of existingRes.rows) {
        if (row.status === 'DONE') continue;
        if (row.task_date) affectedDates.add(row.task_date);
        const upd = updatesById.get(row.id);
        if (upd?.task_date) affectedDates.add(upd.task_date);
      }

      if (affectedDates.size > 0) {
        const dayTasksRes = await client.query(
          `SELECT id, title, task_date, start_time, end_time
           FROM tasks
           WHERE user_id = $1 AND task_date = ANY($2::date[]) AND status <> 'DONE'`,
          [req.user.id, Array.from(affectedDates)],
        );

        const mergedBlocks = [];
        const seen = new Set();
        for (const row of dayTasksRes.rows) {
          seen.add(row.id);
          const upd = updatesById.get(row.id);
          mergedBlocks.push(
            upd
              ? {
                  id: row.id,
                  title: row.title,
                  task_date: upd.task_date,
                  start_time: upd.start_time,
                  end_time: upd.end_time,
                }
              : {
                  id: row.id,
                  title: row.title,
                  task_date: row.task_date,
                  start_time: normalizeTimeString(row.start_time),
                  end_time: normalizeTimeString(row.end_time),
                },
          );
        }
        for (const upd of body.updates) {
          const existing = existingById.get(upd.id);
          if (
            !seen.has(upd.id) &&
            existing?.status !== 'DONE' &&
            upd.task_date &&
            upd.start_time &&
            upd.end_time
          ) {
            mergedBlocks.push({
              id: upd.id,
              title: existing?.title || upd.id,
              task_date: upd.task_date,
              start_time: upd.start_time,
              end_time: upd.end_time,
            });
          }
        }

        const updatedIds = new Set(
          body.updates
            .filter(
              (u) =>
                existingById.get(u.id)?.status !== 'DONE' &&
                u.task_date &&
                u.start_time &&
                u.end_time,
            )
            .map((u) => u.id),
        );
        const updatedBlocks = mergedBlocks.filter((b) => updatedIds.has(b.id));
        const otherBlocks = mergedBlocks.filter((b) => !updatedIds.has(b.id));

        let conflict = findScheduleOverlaps(updatedBlocks)[0] || null;
        if (!conflict) {
          for (const updBlock of updatedBlocks) {
            const matched = otherBlocks.find(
              (other) => findScheduleOverlaps([other, updBlock]).length > 0,
            );
            if (matched) {
              conflict = findScheduleOverlaps([matched, updBlock])[0];
              break;
            }
          }
        }
        if (conflict) {
          throw new AppError(
            409,
            `Schedule overlaps between "${conflict.first}" and "${conflict.second}"`,
          );
        }
      }

      const results = [];
      for (const upd of body.updates) {
        const { rows } = await client.query(
          `UPDATE tasks
           SET task_date = $1::date,
               start_time = $2::time,
               end_time = $3::time,
               updated_at = now()
           WHERE id = $4 AND user_id = $5
           RETURNING ${TASK_COLS}`,
          [upd.task_date, upd.start_time, upd.end_time, upd.id, req.user.id],
        );
        results.push(formatTask(rows[0]));
      }
      return results;
    });

    return res.json({ tasks: updated });
  });

  router.post('/plan', async (req, res) => {
    const body = validate(planDayRequestSchema, req.body || {});
    const today = todayInTz(new Date(), config.timeZone);
    const date = body.date || today;
    const isToday = date === today;
    const nowMinutes = isToday ? minutesNowInTz(new Date(), config.timeZone) : null;

    const { rows } = await pool.query(
      body.includeInbox
        ? `SELECT ${TASK_COLS}
           FROM tasks
           WHERE user_id = $1 AND status <> 'DONE' AND (task_date = $2::date OR task_date IS NULL)
           ORDER BY created_at ASC`
        : `SELECT ${TASK_COLS}
           FROM tasks
           WHERE user_id = $1 AND status <> 'DONE' AND task_date = $2::date
           ORDER BY created_at ASC`,
      [req.user.id, date],
    );

    const tasks = rows.map(formatTask);
    const plan = planDay({ date, tasks, nowMinutes, isToday });
    return res.json(plan);
  });

  router.post('/command', async (req, res) => {
    const body = validate(commandRequestSchema, req.body);
    const parsed = parseCommand(body.text);
    if (parsed.type === 'unknown') {
      throw new AppError(400, parsed.error);
    }

    const today = body.date || todayInTz(new Date(), config.timeZone);

    if (parsed.type === 'add') {
      const duration = 30;
      const endTime = computeAutoEndTime(parsed.time, duration);
      const { rows } = await pool.query(
        `INSERT INTO tasks (user_id, title, on_board, task_date, start_time, end_time, duration_min)
         VALUES ($1, $2, false, $3::date, $4::time, $5::time, $6)
         RETURNING ${TASK_COLS}`,
        [req.user.id, parsed.title, today, parsed.time, endTime, duration],
      );
      return res.status(201).json({
        status: 'applied',
        action: 'add',
        task: formatTask(rows[0]),
        message: `Added "${parsed.title}" at ${parsed.time}`,
      });
    }

    const { rows: openRows } = await pool.query(
      `SELECT ${TASK_COLS}
       FROM tasks
       WHERE user_id = $1 AND status <> 'DONE'
       ORDER BY updated_at DESC`,
      [req.user.id],
    );

    let target;
    if (body.selectedTaskId) {
      target = openRows.find((r) => r.id === body.selectedTaskId);
      if (!target) {
        throw new AppError(404, 'Selected task not found');
      }
    } else {
      const matches = matchTasksByQuery(openRows, parsed.query);
      if (matches.length === 0) {
        throw new AppError(404, `No open task matches "${parsed.query}"`);
      }
      if (matches.length > 1) {
        return res.json({
          status: 'ambiguous',
          action: parsed.type,
          matches: matches.slice(0, 6).map(formatTask),
          message: `Multiple tasks match "${parsed.query}". Pick one.`,
        });
      }
      target = matches[0];
    }

    if (parsed.type === 'move') {
      const duration = target.duration_min || 30;
      const endTime = computeAutoEndTime(parsed.time, duration);
      const targetDate = target.task_date || today;
      const movedTask = await withTransaction(pool, async (client) => {
        await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);

        const dayTasksRes = await client.query(
          `SELECT id, title, task_date, start_time, end_time
           FROM tasks
           WHERE user_id = $1 AND task_date = $2::date AND status <> 'DONE' AND id <> $3`,
          [req.user.id, targetDate, target.id],
        );

        const candidateBlock = {
          id: target.id,
          title: target.title,
          task_date: targetDate,
          start_time: parsed.time,
          end_time: endTime,
        };

        const conflict = dayTasksRes.rows
          .map((r) => ({
            id: r.id,
            title: r.title,
            task_date: r.task_date,
            start_time: normalizeTimeString(r.start_time),
            end_time: normalizeTimeString(r.end_time),
          }))
          .find((other) => findScheduleOverlaps([other, candidateBlock]).length > 0);

        if (conflict) {
          throw new AppError(
            409,
            `Cannot move "${target.title}" to ${parsed.time}: overlaps with "${conflict.title}"`,
          );
        }

        const { rows } = await client.query(
          `UPDATE tasks
           SET task_date = $1::date, start_time = $2::time, end_time = $3::time, updated_at = now()
           WHERE id = $4 AND user_id = $5
           RETURNING ${TASK_COLS}`,
          [targetDate, parsed.time, endTime, target.id, req.user.id],
        );
        return formatTask(rows[0]);
      });

      return res.json({
        status: 'applied',
        action: 'move',
        task: movedTask,
        message: `Moved "${movedTask.title}" to ${parsed.time}`,
      });
    }

    // parsed.type === 'done'
    const updatedTask = await withTransaction(pool, async (client) => {
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
      const freshRes = await client.query(
        `SELECT ${TASK_COLS} FROM tasks WHERE id = $1 AND user_id = $2`,
        [target.id, req.user.id],
      );
      const fresh = freshRes.rows[0];
      if (!fresh) throw new AppError(404, 'Task not found');
      assertValidStatusTransition(fresh.status, 'DONE', fresh.on_board);
      const { rows } = await client.query(
        `UPDATE tasks SET status = 'DONE', updated_at = now()
         WHERE id = $1 AND user_id = $2
         RETURNING ${TASK_COLS}`,
        [fresh.id, req.user.id],
      );
      return formatTask(rows[0]);
    });

    return res.json({
      status: 'applied',
      action: 'done',
      task: updatedTask,
      message: `Marked "${updatedTask.title}" done`,
    });
  });

  router.patch('/:id/status', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(taskStatusSchema, req.body);

    const task = await withTransaction(pool, async (client) => {
      // Lock the user's row so concurrent IN_PROGRESS transitions cannot race past WIP limit 3.
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);

      const { rows } = await client.query(
        `SELECT ${TASK_COLS} FROM tasks WHERE id = $1 AND user_id = $2`,
        [id, req.user.id],
      );
      const existing = rows[0];
      if (!existing) {
        throw new AppError(404, 'Task not found');
      }

      assertValidStatusTransition(existing.status, body.status, existing.on_board);

      if (existing.on_board && body.status === 'IN_PROGRESS' && existing.status !== 'IN_PROGRESS') {
        await assertWipLimit(client, req.user.id, id);
      }

      const updated = await client.query(
        `UPDATE tasks
         SET status = $1, updated_at = now()
         WHERE id = $2 AND user_id = $3
         RETURNING ${TASK_COLS}`,
        [body.status, id, req.user.id],
      );
      return formatTask(updated.rows[0]);
    });

    return res.json({ task });
  });

  router.patch('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(taskUpdateSchema, req.body);

    const task = await withTransaction(pool, async (client) => {
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);

      const { rows: existingRows } = await client.query(
        `SELECT ${TASK_COLS} FROM tasks WHERE id = $1 AND user_id = $2`,
        [id, req.user.id],
      );
      const existing = existingRows[0];
      if (!existing) {
        throw new AppError(404, 'Task not found');
      }

      if (body.ick_id !== undefined && body.ick_id !== null) {
        await ensureIckOwnedByUser(client, req.user.id, body.ick_id);
      }
      if (body.goal_id !== undefined && body.goal_id !== null) {
        await ensureGoalOwnedByUser(client, req.user.id, body.goal_id);
      }

      const nextStart =
        body.start_time !== undefined ? body.start_time : normalizeTimeString(existing.start_time);
      const nextEnd =
        body.end_time !== undefined ? body.end_time : normalizeTimeString(existing.end_time);
      if (nextStart && nextEnd && nextEnd <= nextStart) {
        throw new AppError(400, 'Validation failed', {
          end_time: 'End time must be after start time',
        });
      }

      const fields = [];
      const values = [];
      let idx = 1;

      if (body.title !== undefined) {
        fields.push(`title = $${idx++}`);
        values.push(body.title);
      }
      if (body.ick_id !== undefined) {
        fields.push(`ick_id = $${idx++}::uuid`);
        values.push(body.ick_id);
      }
      if (body.goal_id !== undefined) {
        fields.push(`goal_id = $${idx++}::uuid`);
        values.push(body.goal_id);
      }
      if (body.on_board !== undefined) {
        fields.push(`on_board = $${idx++}`);
        values.push(body.on_board);
        if (body.on_board && existing.status === 'IN_PROGRESS' && !existing.on_board) {
          await assertWipLimit(client, req.user.id, id);
        }
        if (!body.on_board && existing.on_board && existing.status === 'IN_PROGRESS') {
          fields.push(`status = 'TODO'`);
        }
      }
      if (body.task_date !== undefined) {
        fields.push(`task_date = $${idx++}::date`);
        values.push(body.task_date);
      }
      if (body.start_time !== undefined) {
        fields.push(`start_time = $${idx++}::time`);
        values.push(body.start_time);
      }
      if (body.end_time !== undefined) {
        fields.push(`end_time = $${idx++}::time`);
        values.push(body.end_time);
      }
      if (body.duration_min !== undefined) {
        fields.push(`duration_min = $${idx++}`);
        values.push(body.duration_min);
      }
      if (body.energy_level !== undefined) {
        fields.push(`energy_level = $${idx++}`);
        values.push(body.energy_level);
      }

      fields.push(`updated_at = now()`);
      values.push(id, req.user.id);

      const { rows } = await client.query(
        `UPDATE tasks
         SET ${fields.join(', ')}
         WHERE id = $${idx++} AND user_id = $${idx}
         RETURNING ${TASK_COLS}`,
        values,
      );
      return formatTask(rows[0]);
    });

    return res.json({ task });
  });

  router.delete('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2', [
      id,
      req.user.id,
    ]);
    if (rowCount === 0) {
      throw new AppError(404, 'Task not found');
    }
    return res.status(204).end();
  });

  return router;
}
