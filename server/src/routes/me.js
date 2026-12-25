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
    const [userRes, icksRes, visionRes, tasksRes, logsRes, expensesRes, budgetsRes] =
      await Promise.all([
        pool.query(
          `SELECT id, username, name, role, theme_mode, last_login_at, created_at
           FROM users WHERE id = $1`,
          [userId],
        ),
        pool.query(
          `SELECT id, title, counter_goal, is_active, created_at
           FROM ick_items WHERE user_id = $1 ORDER BY created_at ASC`,
          [userId],
        ),
        pool.query(
          `SELECT id, year, anchor_quote, categories, updated_at
           FROM vision_boards WHERE user_id = $1 ORDER BY year ASC`,
          [userId],
        ),
        pool.query(
          `SELECT id, ick_id, title, on_board, status, task_date, start_time, end_time,
                  duration_min, energy_level, created_at, updated_at
           FROM tasks WHERE user_id = $1 ORDER BY created_at ASC`,
          [userId],
        ),
        pool.query(
          `SELECT id, log_date, water_count, mood_pixel, focus_minutes, extra_data
           FROM daily_logs WHERE user_id = $1 ORDER BY log_date ASC`,
          [userId],
        ),
        pool.query(
          `SELECT id, title, amount::text AS amount, category, spent_on, created_at
           FROM expenses WHERE user_id = $1 ORDER BY spent_on ASC, created_at ASC`,
          [userId],
        ),
        pool.query(
          `SELECT category, monthly_limit::text AS monthly_limit
           FROM budgets WHERE user_id = $1 ORDER BY category ASC`,
          [userId],
        ),
      ]);

    const today = todayInTz(new Date(), config.timeZone);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="life-os-export-${today}.json"`,
    );
    return res.json({
      exported_at: new Date().toISOString(),
      timezone: config.timeZone,
      profile: userRes.rows[0],
      icks: icksRes.rows,
      vision_boards: visionRes.rows,
      tasks: tasksRes.rows,
      daily_logs: logsRes.rows,
      expenses: expensesRes.rows,
      budgets: budgetsRes.rows,
    });
  });

  return router;
}
