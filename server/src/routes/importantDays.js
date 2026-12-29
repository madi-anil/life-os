import { Router } from 'express';
import {
  DEFAULT_TIMEZONE,
  daysUntilImportantDay,
  importantDayCreateSchema,
  importantDayUpdateSchema,
  todayInTz,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';

const MAX_PG_SERIAL_ID = 2147483647;
const IMPORTANT_DAY_COLS = `id, title, day_date, recurring_yearly, category, note, custom_nudge, created_at`;

function parseSerialId(rawId) {
  const str = String(rawId ?? '');
  if (!/^[1-9]\d*$/.test(str)) {
    throw new AppError(400, 'Invalid ID');
  }
  const id = Number(str);
  if (!Number.isSafeInteger(id) || id < 1 || id > MAX_PG_SERIAL_ID) {
    throw new AppError(400, 'Invalid ID');
  }
  return id;
}

function formatImportantDay(row, today, timeZone) {
  const dayDate = row.day_date instanceof Date ? todayInTz(row.day_date, timeZone) : row.day_date;
  const daysUntil = daysUntilImportantDay(dayDate, today, Boolean(row.recurring_yearly));
  return {
    id: row.id,
    title: row.title,
    day_date: dayDate,
    recurring_yearly: Boolean(row.recurring_yearly),
    category: row.category,
    note: row.note ?? '',
    custom_nudge: row.custom_nudge ?? '',
    created_at: row.created_at,
    daysUntil,
  };
}

function compareUpcomingDays(a, b) {
  const aUpcoming = typeof a.daysUntil === 'number' && a.daysUntil >= 0;
  const bUpcoming = typeof b.daysUntil === 'number' && b.daysUntil >= 0;

  if (aUpcoming && bUpcoming) {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    return String(a.title || '').localeCompare(String(b.title || ''));
  }
  if (aUpcoming) return -1;
  if (bUpcoming) return 1;

  const aHasNum = typeof a.daysUntil === 'number';
  const bHasNum = typeof b.daysUntil === 'number';
  if (aHasNum && bHasNum) {
    if (a.daysUntil !== b.daysUntil) return b.daysUntil - a.daysUntil;
    return String(a.title || '').localeCompare(String(b.title || ''));
  }
  if (aHasNum) return -1;
  if (bHasNum) return 1;

  return String(a.day_date || '').localeCompare(String(b.day_date || ''));
}

export function createImportantDaysRouter({ pool, config, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const { rows } = await pool.query(
      `SELECT ${IMPORTANT_DAY_COLS}
       FROM important_days
       WHERE user_id = $1
       ORDER BY day_date ASC, created_at ASC`,
      [req.user.id],
    );

    const days = rows
      .map((row) => formatImportantDay(row, today, timeZone))
      .sort(compareUpcomingDays);

    return res.json({ days, today });
  });

  router.post('/', async (req, res) => {
    const body = validate(importantDayCreateSchema, req.body);
    const today = todayInTz(new Date(), timeZone);

    const { rows } = await pool.query(
      `INSERT INTO important_days (
         user_id, title, day_date, recurring_yearly, category, note, custom_nudge
       )
       VALUES ($1, $2, $3::date, $4, $5, $6, $7)
       RETURNING ${IMPORTANT_DAY_COLS}`,
      [
        req.user.id,
        body.title,
        body.day_date,
        body.recurring_yearly,
        body.category,
        body.note,
        body.custom_nudge,
      ],
    );

    return res.status(201).json({ day: formatImportantDay(rows[0], today, timeZone) });
  });

  router.patch('/:id', async (req, res) => {
    const id = parseSerialId(req.params.id);
    const body = validate(importantDayUpdateSchema, req.body);
    const today = todayInTz(new Date(), timeZone);

    const sets = [];
    const values = [];
    let idx = 1;

    if (body.title !== undefined) {
      sets.push(`title = $${idx++}`);
      values.push(body.title);
    }
    if (body.day_date !== undefined) {
      sets.push(`day_date = $${idx++}::date`);
      values.push(body.day_date);
    }
    if (body.recurring_yearly !== undefined) {
      sets.push(`recurring_yearly = $${idx++}`);
      values.push(body.recurring_yearly);
    }
    if (body.category !== undefined) {
      sets.push(`category = $${idx++}`);
      values.push(body.category);
    }
    if (body.note !== undefined) {
      sets.push(`note = $${idx++}`);
      values.push(body.note);
    }
    if (body.custom_nudge !== undefined) {
      sets.push(`custom_nudge = $${idx++}`);
      values.push(body.custom_nudge);
    }

    values.push(id, req.user.id);
    const { rows } = await pool.query(
      `UPDATE important_days
       SET ${sets.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING ${IMPORTANT_DAY_COLS}`,
      values,
    );

    if (!rows[0]) {
      throw new AppError(404, 'Important day not found');
    }

    return res.json({ day: formatImportantDay(rows[0], today, timeZone) });
  });

  router.delete('/:id', async (req, res) => {
    const id = parseSerialId(req.params.id);
    const { rowCount } = await pool.query(
      'DELETE FROM important_days WHERE id = $1 AND user_id = $2',
      [id, req.user.id],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Important day not found');
    }
    return res.status(204).end();
  });

  return router;
}
