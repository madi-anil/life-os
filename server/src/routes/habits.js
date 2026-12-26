import { Router } from 'express';
import {
  DEFAULT_TIMEZONE,
  MAX_FREEZES_PER_WEEK,
  MIN_HABIT_LOG_DATE,
  dateStringSchema,
  habitCreateSchema,
  habitLogPutSchema,
  habitUpdateSchema,
  isFutureDateInTz,
  isoWeekBoundsInTz,
  todayInTz,
  uuidSchema,
} from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';
import { computeHabitStrength } from '../services/habitStrength.js';

function summarizeHabit(habit, logs, today, weekStart, weekEnd, timeZone) {
  const createdDate = todayInTz(new Date(habit.created_at), timeZone);
  const earliestLog = logs[0]?.log_date;
  const rawStart = earliestLog && earliestLog < createdDate ? earliestLog : createdDate;
  const startDate = rawStart < MIN_HABIT_LOG_DATE ? MIN_HABIT_LOG_DATE : rawStart;

  let todayStatus = null;
  let weekDoneCount = 0;
  let weekFreezeUsed = false;

  for (const log of logs) {
    if (log.log_date === today) {
      todayStatus = log.status;
    }
    if (log.log_date >= weekStart && log.log_date <= weekEnd) {
      if (log.status === 'DONE') {
        weekDoneCount += 1;
      } else if (log.status === 'FROZEN') {
        weekFreezeUsed = true;
      }
    }
  }

  return {
    id: habit.id,
    title: habit.title,
    target_per_week: habit.target_per_week,
    goal_id: habit.goal_id ?? null,
    is_active: habit.is_active,
    created_at: habit.created_at,
    strength_pct: computeHabitStrength({ logs, startDate, todayStr: today }),
    today_status: todayStatus,
    week_done_count: weekDoneCount,
    week_freeze_used: weekFreezeUsed,
  };
}

export function createHabitsRouter({ pool, config, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const includeAll = req.query.all === 'true';
    const today = todayInTz(new Date(), timeZone);
    const { weekStart, weekEnd } = isoWeekBoundsInTz(today, timeZone);

    const [habitsRes, logsRes] = await Promise.all([
      pool.query(
        `SELECT id, title, target_per_week, goal_id, is_active, created_at
         FROM habits
         WHERE user_id = $1 ${includeAll ? '' : 'AND is_active = true'}
         ORDER BY created_at ASC`,
        [req.user.id],
      ),
      pool.query(
        `SELECT habit_id, log_date, status
         FROM habit_logs
         WHERE user_id = $1
         ORDER BY log_date ASC`,
        [req.user.id],
      ),
    ]);

    const logsByHabit = new Map();
    for (const row of logsRes.rows) {
      let arr = logsByHabit.get(row.habit_id);
      if (!arr) {
        arr = [];
        logsByHabit.set(row.habit_id, arr);
      }
      arr.push(row);
    }

    const habits = habitsRes.rows.map((h) =>
      summarizeHabit(h, logsByHabit.get(h.id) || [], today, weekStart, weekEnd, timeZone),
    );

    return res.json({ habits });
  });

  router.post('/', async (req, res) => {
    const body = validate(habitCreateSchema, req.body);

    if (body.goal_id) {
      const goalRes = await pool.query('SELECT id FROM goals WHERE id = $1 AND user_id = $2', [
        body.goal_id,
        req.user.id,
      ]);
      if (!goalRes.rows[0]) {
        throw new AppError(404, 'Linked goal not found');
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO habits (user_id, title, target_per_week, goal_id, created_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, title, target_per_week, goal_id, is_active, created_at`,
      [req.user.id, body.title, body.target_per_week, body.goal_id ?? null, new Date()],
    );

    return res.status(201).json({
      habit: {
        ...rows[0],
        strength_pct: 0,
        today_status: null,
        week_done_count: 0,
        week_freeze_used: false,
      },
    });
  });

  router.patch('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(habitUpdateSchema, req.body);

    if (body.goal_id !== undefined && body.goal_id !== null) {
      const goalRes = await pool.query('SELECT id FROM goals WHERE id = $1 AND user_id = $2', [
        body.goal_id,
        req.user.id,
      ]);
      if (!goalRes.rows[0]) {
        throw new AppError(404, 'Linked goal not found');
      }
    }

    const fields = [];
    const values = [];
    let idx = 1;

    if (body.title !== undefined) {
      fields.push(`title = $${idx++}`);
      values.push(body.title);
    }
    if (body.target_per_week !== undefined) {
      fields.push(`target_per_week = $${idx++}`);
      values.push(body.target_per_week);
    }
    if (body.goal_id !== undefined) {
      fields.push(`goal_id = $${idx++}`);
      values.push(body.goal_id);
    }
    if (body.is_active !== undefined) {
      fields.push(`is_active = $${idx++}`);
      values.push(body.is_active);
    }

    values.push(id, req.user.id);
    const { rows } = await pool.query(
      `UPDATE habits
       SET ${fields.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING id, title, target_per_week, goal_id, is_active, created_at`,
      values,
    );

    if (!rows[0]) {
      throw new AppError(404, 'Habit not found');
    }

    const logsRes = await pool.query(
      `SELECT log_date, status FROM habit_logs
       WHERE habit_id = $1 AND user_id = $2
       ORDER BY log_date ASC`,
      [id, req.user.id],
    );

    const today = todayInTz(new Date(), timeZone);
    const { weekStart, weekEnd } = isoWeekBoundsInTz(today, timeZone);

    return res.json({
      habit: summarizeHabit(rows[0], logsRes.rows, today, weekStart, weekEnd, timeZone),
    });
  });

  router.delete('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query('DELETE FROM habits WHERE id = $1 AND user_id = $2', [
      id,
      req.user.id,
    ]);
    if (rowCount === 0) {
      throw new AppError(404, 'Habit not found');
    }
    return res.status(204).end();
  });

  router.put('/:id/logs/:date', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const date = validate(dateStringSchema, req.params.date);
    if (isFutureDateInTz(date, new Date(), timeZone)) {
      throw new AppError(400, 'Cannot log habit for a future date');
    }
    if (date < MIN_HABIT_LOG_DATE) {
      throw new AppError(400, `Date must be on or after ${MIN_HABIT_LOG_DATE}`);
    }
    const body = validate(habitLogPutSchema, req.body);

    const result = await withTransaction(pool, async (client) => {
      const habitRes = await client.query(
        'SELECT id, title, target_per_week, goal_id, is_active, created_at FROM habits WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [id, req.user.id],
      );
      const habit = habitRes.rows[0];
      if (!habit) {
        throw new AppError(404, 'Habit not found');
      }

      let logRow = null;
      if (body.status === null) {
        await client.query(
          'DELETE FROM habit_logs WHERE habit_id = $1 AND user_id = $2 AND log_date = $3::date',
          [id, req.user.id, date],
        );
      } else {
        if (body.status === 'FROZEN') {
          const { weekStart, weekEnd } = isoWeekBoundsInTz(date, timeZone);
          const freezeRes = await client.query(
            `SELECT COUNT(*)::int AS count
             FROM habit_logs
             WHERE habit_id = $1
               AND status = 'FROZEN'
               AND log_date >= $2::date
               AND log_date <= $3::date
               AND log_date <> $4::date`,
            [id, weekStart, weekEnd, date],
          );
          if ((freezeRes.rows[0]?.count || 0) >= MAX_FREEZES_PER_WEEK) {
            throw new AppError(409, 'Freeze limit of 1 day per ISO week reached');
          }
        }

        const upsertRes = await client.query(
          `INSERT INTO habit_logs (habit_id, user_id, log_date, status)
           VALUES ($1, $2, $3::date, $4)
           ON CONFLICT (habit_id, log_date)
           DO UPDATE SET status = EXCLUDED.status
           RETURNING habit_id, log_date, status, created_at`,
          [id, req.user.id, date, body.status],
        );
        logRow = upsertRes.rows[0];
      }

      const logsRes = await client.query(
        `SELECT log_date, status FROM habit_logs
         WHERE habit_id = $1 AND user_id = $2
         ORDER BY log_date ASC`,
        [id, req.user.id],
      );

      const today = todayInTz(new Date(), timeZone);
      const { weekStart, weekEnd } = isoWeekBoundsInTz(today, timeZone);
      const summary = summarizeHabit(habit, logsRes.rows, today, weekStart, weekEnd, timeZone);

      return {
        log: logRow,
        habit_log: logRow,
        strength_pct: summary.strength_pct,
        today_status: summary.today_status,
        week_done_count: summary.week_done_count,
        week_freeze_used: summary.week_freeze_used,
      };
    });

    return res.json(result);
  });

  return router;
}
