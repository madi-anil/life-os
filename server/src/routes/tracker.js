import { Router } from 'express';
import {
  DEFAULT_TIMEZONE,
  TRACKER_AREA_KEYS,
  TRACKER_DEFAULT_YEAR,
  computeMonthScore,
  computeYearScore,
  monthDateBounds,
  normalizeTrackerConfig,
  todayInTz,
  trackerConfigUpdateSchema,
  trackerTickSchema,
} from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';

const MIN_YEAR = 2020;
const MAX_YEAR = 2035;

function parseYear(raw, fallbackYear = TRACKER_DEFAULT_YEAR) {
  if (raw === undefined || raw === '') return fallbackYear;
  const str = String(raw).trim();
  if (!/^\d{4}$/.test(str)) {
    throw new AppError(400, `Year must be between ${MIN_YEAR} and ${MAX_YEAR}`);
  }
  const year = Number(str);
  if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
    throw new AppError(400, `Year must be between ${MIN_YEAR} and ${MAX_YEAR}`);
  }
  return year;
}

function parseMonth(raw, fallbackMonth = 1) {
  if (raw === undefined || raw === '') return fallbackMonth;
  const str = String(raw).trim();
  if (!/^\d{1,2}$/.test(str)) {
    throw new AppError(400, 'Month must be between 1 and 12');
  }
  const month = Number(str);
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new AppError(400, 'Month must be between 1 and 12');
  }
  return month;
}

function defaultYearMonth(todayISO) {
  const todayYear = Number(todayISO.slice(0, 4));
  const todayMonth = Number(todayISO.slice(5, 7));
  if (todayYear >= MIN_YEAR && todayYear <= MAX_YEAR) {
    return { year: todayYear, month: todayMonth };
  }
  return { year: TRACKER_DEFAULT_YEAR, month: 1 };
}

function buildEntriesByDate(rows) {
  const entries = {};
  for (const row of rows) {
    const dateISO = String(row.entry_date).slice(0, 10);
    if (!Object.prototype.hasOwnProperty.call(entries, dateISO)) {
      entries[dateISO] = {};
    }
    if (!Object.prototype.hasOwnProperty.call(entries[dateISO], row.area_key)) {
      entries[dateISO][row.area_key] = {};
    }
    entries[dateISO][row.area_key][row.habit_key] = true;
  }
  return entries;
}

function mergeTrackerConfig(existingConfig, patch) {
  const base = normalizeTrackerConfig(existingConfig);
  const merged = {};

  for (const areaKey of TRACKER_AREA_KEYS) {
    const currentArea = base[areaKey];
    const patchHabits = patch[areaKey]?.habits;

    if (!Array.isArray(patchHabits)) {
      merged[areaKey] = currentArea;
      continue;
    }

    const overrideByKey = new Map(patchHabits.map((h) => [h.key, h]));
    const habits = currentArea.habits.map((habit) => {
      const ov = overrideByKey.get(habit.key);
      if (!ov) return habit;

      const next = { ...habit };
      if (ov.label !== undefined) next.label = ov.label;
      if (ov.url !== undefined) next.url = ov.url;
      if (areaKey === 'ai') {
        if (ov.monthlyTarget !== undefined) next.monthlyTarget = ov.monthlyTarget;
      } else if (ov.weeklyTarget !== undefined) {
        next.weeklyTarget = ov.weeklyTarget;
      }
      return next;
    });

    merged[areaKey] = {
      ...currentArea,
      habits,
    };
  }

  return normalizeTrackerConfig(merged);
}

export function createTrackerRouter({ pool, config, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
  router.use(requireAuth);

  router.get('/config', async (req, res) => {
    const year = parseYear(req.query.year, TRACKER_DEFAULT_YEAR);
    const { rows } = await pool.query(
      'SELECT config FROM year_tracker_configs WHERE user_id = $1 AND year = $2',
      [req.user.id, year],
    );

    return res.json({
      year,
      config: normalizeTrackerConfig(rows[0]?.config),
    });
  });

  router.put('/config', async (req, res) => {
    const rawYear =
      req.query.year !== undefined
        ? req.query.year
        : req.body && typeof req.body === 'object'
          ? req.body.year
          : undefined;
    const year = parseYear(rawYear, TRACKER_DEFAULT_YEAR);
    const body = validate(trackerConfigUpdateSchema, req.body);

    const savedConfig = await withTransaction(pool, async (client) => {
      // Lock the user row so concurrent first-time config upserts merge atomically.
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);

      const existingRes = await client.query(
        'SELECT config FROM year_tracker_configs WHERE user_id = $1 AND year = $2 FOR UPDATE',
        [req.user.id, year],
      );

      const merged = mergeTrackerConfig(existingRes.rows[0]?.config, body);
      const { rows } = await client.query(
        `INSERT INTO year_tracker_configs (user_id, year, config, updated_at)
         VALUES ($1, $2, $3::jsonb, NOW())
         ON CONFLICT (user_id, year)
         DO UPDATE SET config = EXCLUDED.config, updated_at = NOW()
         RETURNING config`,
        [req.user.id, year, JSON.stringify(merged)],
      );

      return normalizeTrackerConfig(rows[0]?.config);
    });

    return res.json({ year, config: savedConfig });
  });

  router.get('/month', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const defaults = defaultYearMonth(today);
    const year = parseYear(req.query.year, defaults.year);
    const month = parseMonth(req.query.month, defaults.month);
    const { start, end } = monthDateBounds(`${year}-${String(month).padStart(2, '0')}`);

    const [configRes, entriesRes] = await Promise.all([
      pool.query('SELECT config FROM year_tracker_configs WHERE user_id = $1 AND year = $2', [
        req.user.id,
        year,
      ]),
      pool.query(
        `SELECT entry_date, area_key, habit_key
         FROM year_tracker_entries
         WHERE user_id = $1
           AND entry_date >= $2::date
           AND entry_date <= $3::date
           AND value = 1
         ORDER BY entry_date ASC, area_key ASC, habit_key ASC`,
        [req.user.id, start, end],
      ),
    ]);

    const trackerConfig = normalizeTrackerConfig(configRes.rows[0]?.config);
    const entries = buildEntriesByDate(entriesRes.rows);
    const score = computeMonthScore({
      year,
      month,
      entriesByDate: entries,
      config: trackerConfig,
      todayISO: today,
    });

    return res.json({
      year,
      month,
      config: trackerConfig,
      entries,
      score,
      today,
    });
  });

  router.get('/year', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const year = parseYear(req.query.year, TRACKER_DEFAULT_YEAR);
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;

    const [configRes, entriesRes] = await Promise.all([
      pool.query('SELECT config FROM year_tracker_configs WHERE user_id = $1 AND year = $2', [
        req.user.id,
        year,
      ]),
      pool.query(
        `SELECT entry_date, area_key, habit_key
         FROM year_tracker_entries
         WHERE user_id = $1
           AND entry_date >= $2::date
           AND entry_date <= $3::date
           AND value = 1
         ORDER BY entry_date ASC, area_key ASC, habit_key ASC`,
        [req.user.id, start, end],
      ),
    ]);

    const trackerConfig = normalizeTrackerConfig(configRes.rows[0]?.config);
    const entriesByDate = buildEntriesByDate(entriesRes.rows);
    const score = computeYearScore({
      year,
      entriesByDate,
      config: trackerConfig,
      todayISO: today,
    });

    return res.json({
      year,
      config: trackerConfig,
      score,
      today,
    });
  });

  router.put('/tick', async (req, res) => {
    const body = validate(trackerTickSchema, req.body);

    if (body.done) {
      const { rows } = await pool.query(
        `INSERT INTO year_tracker_entries (user_id, entry_date, area_key, habit_key, value, updated_at)
         VALUES ($1, $2::date, $3, $4, 1, NOW())
         ON CONFLICT (user_id, entry_date, area_key, habit_key)
         DO UPDATE SET value = 1, updated_at = NOW()
         RETURNING id, entry_date, area_key, habit_key, value, updated_at`,
        [req.user.id, body.entry_date, body.area_key, body.habit_key],
      );
      return res.json({ ok: true, entry: { ...rows[0], done: true } });
    }

    await pool.query(
      `DELETE FROM year_tracker_entries
       WHERE user_id = $1
         AND entry_date = $2::date
         AND area_key = $3
         AND habit_key = $4`,
      [req.user.id, body.entry_date, body.area_key, body.habit_key],
    );

    return res.json({
      ok: true,
      entry: {
        entry_date: body.entry_date,
        area_key: body.area_key,
        habit_key: body.habit_key,
        value: 0,
        done: false,
      },
    });
  });

  return router;
}
