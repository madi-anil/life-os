import { Router } from 'express';
import {
  DEFAULT_TIMEZONE,
  MIN_HABIT_LOG_DATE,
  addDaysToDateString,
  circleSharePutSchema,
  dateStringSchema,
  isoWeekBoundsInTz,
  monthDateBounds,
  monthInTz,
  todayInTz,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';
import { computeHabitStrength } from '../services/habitStrength.js';

function resolveWeekBounds(rawWeekStart, timeZone) {
  if (rawWeekStart !== undefined) {
    const validDate = validate(dateStringSchema, rawWeekStart);
    return isoWeekBoundsInTz(validDate, timeZone);
  }
  return isoWeekBoundsInTz(new Date(), timeZone);
}

async function computeWeeklyMetrics(pool, userId, weekStart, weekEnd, timeZone) {
  const today = todayInTz(new Date(), timeZone);
  const month = monthInTz(new Date(), timeZone);
  const { start: monthStart, end: monthEnd } = monthDateBounds(month);

  const [tasksRes, habitsRes, habitLogsRes, spendingRes, shareRes] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'DONE')::int AS done
       FROM tasks
       WHERE user_id = $1
         AND task_date >= $2::date
         AND task_date <= $3::date`,
      [userId, weekStart, weekEnd],
    ),
    pool.query(
      `SELECT id, created_at
       FROM habits
       WHERE user_id = $1 AND is_active = true`,
      [userId],
    ),
    pool.query(
      `SELECT habit_id, log_date, status
       FROM habit_logs
       WHERE user_id = $1
       ORDER BY log_date ASC`,
      [userId],
    ),
    pool.query(
      `SELECT COALESCE(ROUND(SUM(amount), 2), 0)::text AS total
       FROM expenses
       WHERE user_id = $1
         AND spent_on >= $2::date
         AND spent_on <= $3::date`,
      [userId, monthStart, monthEnd],
    ),
    pool.query(
      `SELECT id
       FROM weekly_circle_shares
       WHERE user_id = $1 AND week_start = $2::date`,
      [userId, weekStart],
    ),
  ]);

  const tasksTotal = tasksRes.rows[0]?.total || 0;
  const tasksDone = tasksRes.rows[0]?.done || 0;
  const taskCompletionPct = tasksTotal === 0 ? 0 : Math.round((tasksDone / tasksTotal) * 100);

  const logsByHabit = new Map();
  for (const row of habitLogsRes.rows) {
    let arr = logsByHabit.get(row.habit_id);
    if (!arr) {
      arr = [];
      logsByHabit.set(row.habit_id, arr);
    }
    arr.push(row);
  }

  let habitStrengthPct = 0;
  if (habitsRes.rows.length > 0) {
    let strengthSum = 0;
    for (const habit of habitsRes.rows) {
      const logs = logsByHabit.get(habit.id) || [];
      const createdDate = todayInTz(new Date(habit.created_at), timeZone);
      const earliestLog = logs[0]?.log_date;
      const rawStart = earliestLog && earliestLog < createdDate ? earliestLog : createdDate;
      const startDate = rawStart < MIN_HABIT_LOG_DATE ? MIN_HABIT_LOG_DATE : rawStart;
      strengthSum += computeHabitStrength({ logs, startDate, todayStr: today });
    }
    habitStrengthPct = Math.round(strengthSum / habitsRes.rows.length);
  }

  return {
    week_start: weekStart,
    week_end: weekEnd,
    task_completion_pct: taskCompletionPct,
    tasks_done: tasksDone,
    tasks_total: tasksTotal,
    habit_strength_pct: habitStrengthPct,
    spending_total: Number(spendingRes.rows[0]?.total ?? 0),
    month,
    already_shared: Boolean(shareRes.rows[0]),
  };
}

export function createCircleRouter({ pool, config, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
  router.use(requireAuth);

  // Strictly queries ONLY weekly_circle_shares joined to users (display_name only).
  router.get('/', async (req, res) => {
    const { weekStart } = resolveWeekBounds(req.query.week_start, timeZone);

    const { rows } = await pool.query(
      `SELECT s.id, s.user_id, u.name AS display_name, s.week_start,
              s.task_completion_pct, s.habit_strength_pct, s.win_note, s.created_at
       FROM weekly_circle_shares s
       JOIN users u ON u.id = s.user_id
       WHERE s.week_start = $1::date AND u.is_active = true
       ORDER BY s.created_at DESC`,
      [weekStart],
    );

    const myShare = rows.find((r) => r.user_id === req.user.id) || null;
    return res.json({
      week_start: weekStart,
      shares: rows,
      my_share: myShare,
    });
  });

  // Strictly aggregate-only recap derived ONLY from opted-in weekly_circle_shares.
  // Never queries diary_entries, tasks, expenses, icks, vision, or unshared users.
  router.get('/recap', async (req, res) => {
    const { weekStart } = resolveWeekBounds(req.query.week_start, timeZone);

    const [weekSharesRes, streakWeeksRes] = await Promise.all([
      pool.query(
        `SELECT s.task_completion_pct, s.habit_strength_pct, s.win_note
         FROM weekly_circle_shares s
         JOIN users u ON u.id = s.user_id
         WHERE s.week_start = $1::date AND u.is_active = true`,
        [weekStart],
      ),
      pool.query(
        `SELECT DISTINCT s.week_start
         FROM weekly_circle_shares s
         JOIN users u ON u.id = s.user_id
         WHERE s.week_start <= $1::date AND u.is_active = true
         ORDER BY s.week_start DESC
         LIMIT 52`,
        [weekStart],
      ),
    ]);

    const rows = weekSharesRes.rows;
    const optedInCount = rows.length;
    const avgTaskPct =
      optedInCount === 0
        ? 0
        : Math.round(
            rows.reduce((sum, r) => sum + Number(r.task_completion_pct || 0), 0) / optedInCount,
          );
    const avgHabitPct =
      optedInCount === 0
        ? 0
        : Math.round(
            rows.reduce((sum, r) => sum + Number(r.habit_strength_pct || 0), 0) / optedInCount,
          );

    let groupStreakWeeks = 0;
    let expectedWeek = weekStart;
    for (const w of streakWeeksRes.rows) {
      if (w.week_start === expectedWeek) {
        groupStreakWeeks += 1;
        expectedWeek = addDaysToDateString(expectedWeek, -7);
      } else {
        break;
      }
    }

    const tagCounts = new Map();
    for (const row of rows) {
      const matches = String(row.win_note || '').match(/#[A-Za-z0-9_]+/g) || [];
      const seenInNote = new Set();
      for (const m of matches) {
        const tag = m.slice(1).toLowerCase();
        if (seenInNote.has(tag)) continue;
        seenInNote.add(tag);
        tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
      }
    }
    const popularTags = [...tagCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6)
      .map(([tag, count]) => ({ tag, count }));

    return res.json({
      week_start: weekStart,
      opted_in_count: optedInCount,
      avg_task_completion_pct: avgTaskPct,
      avg_habit_strength_pct: avgHabitPct,
      group_streak_weeks: groupStreakWeeks,
      popular_tags: popularTags,
    });
  });

  router.get('/review-summary', async (req, res) => {
    const { weekStart, weekEnd } = resolveWeekBounds(req.query.week_start, timeZone);
    const summary = await computeWeeklyMetrics(pool, req.user.id, weekStart, weekEnd, timeZone);
    return res.json(summary);
  });

  router.put('/me', async (req, res) => {
    const body = validate(circleSharePutSchema, req.body || {});
    const { weekStart, weekEnd } = resolveWeekBounds(body.week_start, timeZone);
    const metrics = await computeWeeklyMetrics(pool, req.user.id, weekStart, weekEnd, timeZone);

    const { rows } = await pool.query(
      `INSERT INTO weekly_circle_shares (user_id, week_start, task_completion_pct, habit_strength_pct, win_note)
       VALUES ($1, $2::date, $3, $4, $5)
       ON CONFLICT (user_id, week_start)
       DO UPDATE SET task_completion_pct = EXCLUDED.task_completion_pct,
                     habit_strength_pct = EXCLUDED.habit_strength_pct,
                     win_note = EXCLUDED.win_note
       RETURNING id, user_id, week_start, task_completion_pct, habit_strength_pct, win_note, created_at`,
      [
        req.user.id,
        weekStart,
        metrics.task_completion_pct,
        metrics.habit_strength_pct,
        body.win_note,
      ],
    );

    return res.json({
      share: {
        ...rows[0],
        display_name: req.user.name,
      },
    });
  });

  router.delete('/me', async (req, res) => {
    const { weekStart } = resolveWeekBounds(req.query.week_start, timeZone);
    const { rowCount } = await pool.query(
      'DELETE FROM weekly_circle_shares WHERE user_id = $1 AND week_start = $2::date',
      [req.user.id, weekStart],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Circle share not found for this week');
    }
    return res.status(204).end();
  });

  return router;
}
