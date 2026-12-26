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
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';

const MAX_EXTRA_DATA_BYTES = 4096;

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
      `SELECT id, log_date, water_count, mood_pixel, focus_minutes, bath_done, extra_data,
              reflection_note, wrapped_up_at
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

    const updated = await withTransaction(pool, async (client) => {
      // Ensure row exists first so atomic deltas/updates work consistently across concurrent tabs.
      await client.query(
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

      if (body.reflection_note !== undefined) {
        sets.push(`reflection_note = $${idx++}`);
        values.push(body.reflection_note);
      }

      if (body.wrapped_up === true) {
        sets.push('wrapped_up_at = now()');
      } else if (body.wrapped_up === false) {
        sets.push('wrapped_up_at = NULL');
      }

      if (body.bath_done !== undefined) {
        sets.push(`bath_done = $${idx++}`);
        values.push(body.bath_done);
      }

      if (body.extra_data !== undefined) {
        const existingRes = await client.query(
          `SELECT extra_data FROM daily_logs WHERE user_id = $1 AND log_date = $2::date FOR UPDATE`,
          [req.user.id, date],
        );
        const merged = { ...(existingRes.rows[0]?.extra_data || {}), ...body.extra_data };
        const serialized = JSON.stringify(merged);
        if (Buffer.byteLength(serialized, 'utf8') > MAX_EXTRA_DATA_BYTES) {
          throw new AppError(400, 'Extra log data must be 4 KB or smaller');
        }
        sets.push(`extra_data = $${idx++}::jsonb`);
        values.push(serialized);
      }

      values.push(req.user.id, date);
      const { rows } = await client.query(
        `UPDATE daily_logs
         SET ${sets.join(', ')}
         WHERE user_id = $${idx++} AND log_date = $${idx}::date
         RETURNING id, log_date, water_count, mood_pixel, focus_minutes, bath_done, extra_data,
                   reflection_note, wrapped_up_at`,
        values,
      );
      return rows[0];
    });

    return res.json({ log: updated });
  });

  return router;
}
