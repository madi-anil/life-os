import { Router } from 'express';
import {
  dailyLogPutSchema,
  dateStringSchema,
  isFutureDateInTz,
  logsQuerySchema,
  monthDateBounds,
  monthInTz,
  todayInTz,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';

export function createLogsRouter({ pool, config, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const query = validate(logsQuerySchema, req.query);
    const today = todayInTz(new Date(), config.timeZone);
    const bounds = monthDateBounds(monthInTz(new Date(), config.timeZone));
    const from = query.from || bounds.start;
    const to = query.to || bounds.end;

    const { rows } = await pool.query(
      `SELECT id, log_date, water_count, mood_pixel, focus_minutes, extra_data
       FROM daily_logs
       WHERE user_id = $1
         AND log_date >= $2::date
         AND log_date <= $3::date
       ORDER BY log_date ASC`,
      [req.user.id, from, to],
    );

    return res.json({ today, from, to, logs: rows });
  });

  router.put('/:date', async (req, res) => {
    const date = validate(dateStringSchema, req.params.date);
    if (isFutureDateInTz(date, new Date(), config.timeZone)) {
      throw new AppError(400, 'Cannot log entries for a future date');
    }
    const body = validate(dailyLogPutSchema, req.body);

    // Ensure row exists first so atomic deltas/updates work consistently across concurrent tabs.
    await pool.query(
      `INSERT INTO daily_logs (user_id, log_date)
       VALUES ($1, $2::date)
       ON CONFLICT (user_id, log_date) DO NOTHING`,
      [req.user.id, date],
    );

    const sets = [];
    const values = [];
    let idx = 1;

    if (body.water_delta !== undefined) {
      sets.push(`water_count = LEAST(100, GREATEST(0, water_count + $${idx++}))`);
      values.push(body.water_delta);
    } else if (body.water_count !== undefined) {
      sets.push(`water_count = $${idx++}`);
      values.push(body.water_count);
    }

    if (body.mood_pixel !== undefined) {
      sets.push(`mood_pixel = $${idx++}`);
      values.push(body.mood_pixel);
    }

    if (body.focus_delta !== undefined) {
      sets.push(`focus_minutes = LEAST(1440, focus_minutes + $${idx++})`);
      values.push(body.focus_delta);
    } else if (body.focus_minutes !== undefined) {
      sets.push(`focus_minutes = $${idx++}`);
      values.push(body.focus_minutes);
    }

    if (body.extra_data !== undefined) {
      sets.push(`extra_data = extra_data || $${idx++}::jsonb`);
      values.push(JSON.stringify(body.extra_data));
    }

    values.push(req.user.id, date);
    const { rows } = await pool.query(
      `UPDATE daily_logs
       SET ${sets.join(', ')}
       WHERE user_id = $${idx++} AND log_date = $${idx}::date
       RETURNING id, log_date, water_count, mood_pixel, focus_minutes, extra_data`,
      values,
    );

    return res.json({ log: rows[0] });
  });

  return router;
}
