import { Router } from 'express';
import {
  DEFAULT_TIMEZONE,
  ICK_TRIGGER_TAGS,
  dateStringSchema,
  ickCreateSchema,
  ickEventCreateSchema,
  ickUpdateSchema,
  isFutureDateInTz,
  todayInTz,
  uuidSchema,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';

function emptyTriggerCounts() {
  const counts = {};
  for (const tag of ICK_TRIGGER_TAGS) {
    counts[tag] = 0;
  }
  return counts;
}

function formatIck(row) {
  return {
    id: row.id,
    title: row.title,
    counter_goal: row.counter_goal,
    reason_why: row.reason_why ?? null,
    cost_inr: row.cost_inr !== null && row.cost_inr !== undefined ? Number(row.cost_inr) : null,
    minutes_saved: row.minutes_saved ?? null,
    is_active: row.is_active,
    created_at: row.created_at,
  };
}

export function createIcksRouter({ pool, config, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);

    const [icksRes, eventsAggRes, savingsRes] = await Promise.all([
      pool.query(
        `SELECT id, title, counter_goal, reason_why, cost_inr::text AS cost_inr,
                minutes_saved, is_active, created_at
         FROM ick_items
         WHERE user_id = $1
         ORDER BY created_at DESC`,
        [req.user.id],
      ),
      pool.query(
        `SELECT
           ick_id,
           event_type,
           trigger_tag,
           COUNT(*)::int AS cnt,
           BOOL_OR(event_type = 'PLEDGE' AND event_date = $2::date) AS pledged_today
         FROM ick_events
         WHERE user_id = $1
         GROUP BY ick_id, event_type, trigger_tag`,
        [req.user.id, today],
      ),
      pool.query(
        `WITH clean_pledges AS (
           SELECT
             p.ick_id,
             COUNT(*)::int AS clean_days
           FROM ick_events p
           WHERE p.user_id = $1
             AND p.event_type = 'PLEDGE'
             AND p.event_date <= '2027-12-31'::date
             AND NOT EXISTS (
               SELECT 1 FROM ick_events s
               WHERE s.ick_id = p.ick_id
                 AND s.user_id = p.user_id
                 AND s.event_type = 'SLIP'
                 AND s.event_date = p.event_date
             )
           GROUP BY p.ick_id
         )
         SELECT
           COALESCE(ROUND(SUM(cp.clean_days * COALESCE(i.cost_inr, 0)), 2), 0)::text AS total_inr_saved,
           COALESCE(SUM(cp.clean_days * COALESCE(i.minutes_saved, 0)), 0)::int AS total_minutes_saved,
           COALESCE(SUM(cp.clean_days), 0)::int AS clean_pledge_days
         FROM ick_items i
         JOIN clean_pledges cp ON cp.ick_id = i.id
         WHERE i.user_id = $1`,
        [req.user.id],
      ),
    ]);

    const pledgedTodaySet = new Set();
    const perIckTriggers = new Map();
    const totalTriggerCounts = emptyTriggerCounts();

    for (const row of eventsAggRes.rows) {
      if (row.event_type === 'PLEDGE' && row.pledged_today) {
        pledgedTodaySet.add(row.ick_id);
      }
      if (row.event_type === 'SLIP' && row.trigger_tag) {
        if (!perIckTriggers.has(row.ick_id)) {
          perIckTriggers.set(row.ick_id, emptyTriggerCounts());
        }
        const ickMap = perIckTriggers.get(row.ick_id);
        ickMap[row.trigger_tag] = (ickMap[row.trigger_tag] || 0) + row.cnt;
        totalTriggerCounts[row.trigger_tag] = (totalTriggerCounts[row.trigger_tag] || 0) + row.cnt;
      }
    }

    const icks = icksRes.rows.map((row) => ({
      ...formatIck(row),
      pledged_today: pledgedTodaySet.has(row.id),
      trigger_counts: perIckTriggers.get(row.id) || emptyTriggerCounts(),
    }));

    const savingsRow = savingsRes.rows[0];
    return res.json({
      icks,
      trigger_counts: totalTriggerCounts,
      savings_2027: {
        total_inr_saved: Number(savingsRow?.total_inr_saved || 0),
        total_minutes_saved: savingsRow?.total_minutes_saved || 0,
        clean_pledge_days: savingsRow?.clean_pledge_days || 0,
      },
    });
  });

  router.post('/', async (req, res) => {
    const body = validate(ickCreateSchema, req.body);
    const costInrStr =
      body.cost_inr !== undefined && body.cost_inr !== null ? body.cost_inr.toFixed(2) : null;

    const { rows } = await pool.query(
      `INSERT INTO ick_items (user_id, title, counter_goal, reason_why, cost_inr, minutes_saved, created_at)
       VALUES ($1, $2, $3, $4, $5::numeric, $6, $7)
       RETURNING id, title, counter_goal, reason_why, cost_inr::text AS cost_inr,
                 minutes_saved, is_active, created_at`,
      [
        req.user.id,
        body.title,
        body.counter_goal,
        body.reason_why ?? null,
        costInrStr,
        body.minutes_saved ?? null,
        new Date(),
      ],
    );
    return res.status(201).json({
      ick: {
        ...formatIck(rows[0]),
        pledged_today: false,
        trigger_counts: emptyTriggerCounts(),
      },
    });
  });

  router.patch('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(ickUpdateSchema, req.body);

    const fields = [];
    const values = [];
    let idx = 1;

    if (body.title !== undefined) {
      fields.push(`title = $${idx++}`);
      values.push(body.title);
    }
    if (body.counter_goal !== undefined) {
      fields.push(`counter_goal = $${idx++}`);
      values.push(body.counter_goal);
    }
    if (body.is_active !== undefined) {
      fields.push(`is_active = $${idx++}`);
      values.push(body.is_active);
    }
    if (body.reason_why !== undefined) {
      fields.push(`reason_why = $${idx++}`);
      values.push(body.reason_why);
    }
    if (body.cost_inr !== undefined) {
      fields.push(`cost_inr = $${idx++}::numeric`);
      values.push(body.cost_inr !== null ? body.cost_inr.toFixed(2) : null);
    }
    if (body.minutes_saved !== undefined) {
      fields.push(`minutes_saved = $${idx++}`);
      values.push(body.minutes_saved);
    }

    values.push(id, req.user.id);
    const { rows } = await pool.query(
      `UPDATE ick_items
       SET ${fields.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING id, title, counter_goal, reason_why, cost_inr::text AS cost_inr,
                 minutes_saved, is_active, created_at`,
      values,
    );
    if (!rows[0]) {
      throw new AppError(404, 'Ick item not found');
    }
    return res.json({ ick: formatIck(rows[0]) });
  });

  router.delete('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query('DELETE FROM ick_items WHERE id = $1 AND user_id = $2', [
      id,
      req.user.id,
    ]);
    if (rowCount === 0) {
      throw new AppError(404, 'Ick item not found');
    }
    return res.status(204).end();
  });

  router.post('/:id/events', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(ickEventCreateSchema, req.body);

    const ickRes = await pool.query('SELECT id FROM ick_items WHERE id = $1 AND user_id = $2', [
      id,
      req.user.id,
    ]);
    if (!ickRes.rows[0]) {
      throw new AppError(404, 'Ick item not found');
    }

    const eventDate = body.event_date || todayInTz(new Date(), timeZone);
    if (isFutureDateInTz(eventDate, new Date(), timeZone)) {
      throw new AppError(400, 'Cannot log event for a future date');
    }

    if (body.event_type === 'PLEDGE') {
      await pool.query(
        `INSERT INTO ick_events (ick_id, user_id, event_type, event_date, trigger_tag)
         VALUES ($1, $2, 'PLEDGE', $3::date, NULL)
         ON CONFLICT (ick_id, event_date) WHERE event_type = 'PLEDGE' DO NOTHING`,
        [id, req.user.id, eventDate],
      );
      const { rows } = await pool.query(
        `SELECT id, ick_id, event_type, event_date, trigger_tag, created_at
         FROM ick_events
         WHERE ick_id = $1 AND user_id = $2 AND event_type = 'PLEDGE' AND event_date = $3::date`,
        [id, req.user.id, eventDate],
      );
      return res.status(201).json({ event: rows[0] });
    }

    const { rows } = await pool.query(
      `INSERT INTO ick_events (ick_id, user_id, event_type, event_date, trigger_tag)
       VALUES ($1, $2, 'SLIP', $3::date, $4)
       RETURNING id, ick_id, event_type, event_date, trigger_tag, created_at`,
      [id, req.user.id, eventDate, body.trigger_tag ?? null],
    );
    return res.status(201).json({ event: rows[0] });
  });

  router.delete('/:id/events/pledge', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const eventDate =
      req.query.date !== undefined
        ? validate(dateStringSchema, req.query.date)
        : todayInTz(new Date(), timeZone);

    const { rowCount } = await pool.query(
      `DELETE FROM ick_events
       WHERE ick_id = $1 AND user_id = $2 AND event_type = 'PLEDGE' AND event_date = $3::date`,
      [id, req.user.id, eventDate],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Pledge not found');
    }
    return res.status(204).end();
  });

  return router;
}
