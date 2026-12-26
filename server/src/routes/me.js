import { Router } from 'express';
import { themeUpdateSchema, todayInTz } from '@life-os/shared';
import { validate } from '../middleware/errors.js';

export function createMeRouter({ pool, config, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.patch('/theme', async (req, res) => {
    const body = validate(themeUpdateSchema, req.body);
    const { rows } = await pool.query(
      `UPDATE users SET theme_mode = $1 WHERE id = $2
       RETURNING id, username, name, role, theme_mode`,
      [body.theme_mode, req.user.id],
    );
    return res.json({ user: rows[0] });
  });

  router.get('/export', async (req, res) => {
    const userId = req.user.id;
    const [
      userRes,
      goalsRes,
      habitsRes,
      habitLogsRes,
      icksRes,
      ickEventsRes,
      visionRes,
      tasksRes,
      logsRes,
      expensesRes,
      budgetsRes,
      recurringBillsRes,
      circleSharesRes,
    ] = await Promise.all([
      pool.query(
        `SELECT id, username, name, role, theme_mode, last_login_at, created_at
           FROM users WHERE id = $1`,
        [userId],
      ),
      pool.query(
        `SELECT id, title, color_token, created_at
           FROM goals WHERE user_id = $1 ORDER BY created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, title, target_per_week, goal_id, is_active, created_at
           FROM habits WHERE user_id = $1 ORDER BY created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT habit_id, log_date, status, created_at
           FROM habit_logs WHERE user_id = $1 ORDER BY log_date ASC, habit_id ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, title, counter_goal, reason_why, cost_inr::text AS cost_inr,
                minutes_saved, is_active, created_at
           FROM ick_items WHERE user_id = $1 ORDER BY created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, ick_id, event_type, event_date, trigger_tag, created_at
           FROM ick_events WHERE user_id = $1 ORDER BY event_date ASC, created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, year, anchor_quote, categories, updated_at
           FROM vision_boards WHERE user_id = $1 ORDER BY year ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, ick_id, goal_id, title, on_board, status, task_date, start_time, end_time,
                  duration_min, energy_level, created_at, updated_at
           FROM tasks WHERE user_id = $1 ORDER BY created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, log_date, water_count, mood_pixel, focus_minutes, extra_data,
                  reflection_note, wrapped_up_at
           FROM daily_logs WHERE user_id = $1 ORDER BY log_date ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, title, amount::text AS amount, category, spent_on, created_at
           FROM expenses WHERE user_id = $1 ORDER BY spent_on ASC, created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT category, monthly_limit::text AS monthly_limit, bucket
           FROM budgets WHERE user_id = $1 ORDER BY category ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, title, amount::text AS amount, category, due_day, last_paid_on,
                is_active, created_at
           FROM recurring_bills WHERE user_id = $1 ORDER BY due_day ASC, created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, week_start, task_completion_pct, habit_strength_pct, win_note, created_at
           FROM weekly_circle_shares WHERE user_id = $1 ORDER BY week_start DESC`,
        [userId],
      ),
    ]);

    const today = todayInTz(new Date(), config.timeZone);
    res.setHeader('Content-Disposition', `attachment; filename="life-os-export-${today}.json"`);
    return res.json({
      exported_at: new Date().toISOString(),
      timezone: config.timeZone,
      profile: userRes.rows[0],
      goals: goalsRes.rows,
      habits: habitsRes.rows,
      habit_logs: habitLogsRes.rows,
      icks: icksRes.rows,
      ick_events: ickEventsRes.rows,
      vision_boards: visionRes.rows,
      tasks: tasksRes.rows,
      daily_logs: logsRes.rows,
      expenses: expensesRes.rows,
      budgets: budgetsRes.rows,
      recurring_bills: recurringBillsRes.rows,
      weekly_circle_shares: circleSharesRes.rows,
    });
  });

  return router;
}
