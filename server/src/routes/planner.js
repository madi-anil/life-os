import { Router } from 'express';
import { z } from 'zod';
import {
  DEFAULT_TIMEZONE,
  PLANNER_AREA_KEYS,
  PLANNER_DEFAULT_FOOD,
  PLANNER_DEFAULT_GOALS,
  PLANNER_DEFAULT_SPLITS,
  addDaysToDateString,
  buildAutoWeekMeals,
  buildShoppingListFromMeals,
  computePlannerDayScore,
  computePostingStreak,
  computeWheelAverage,
  countIronBoostMeals,
  dateStringSchema,
  isoWeekBoundsInTz,
  parseBrainDumpLine,
  plannerBlockCreateSchema,
  plannerBlockPatchSchema,
  plannerDailyPutSchema,
  plannerGoalCreateSchema,
  plannerGoalPatchSchema,
  plannerMealPutSchema,
  plannerPrefsPatchSchema,
  plannerStoryPutSchema,
  plannerWorkoutLogPutSchema,
  plannerWorkoutSplitPutSchema,
  todayInTz,
  uuidSchema,
} from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';

function getWeekDates(weekStart) {
  return Array.from({ length: 7 }, (_, idx) => addDaysToDateString(weekStart, idx));
}

function getMondayDayIndex(dateISO) {
  const [y, m, d] = dateISO.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  return (utcDay + 6) % 7; // 0=Mon..6=Sun
}

async function ensurePlannerDefaults(pool, userId) {
  await pool.query(
    `INSERT INTO planner_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId],
  );
  await pool.query(
    `INSERT INTO planner_story (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId],
  );

  const [goalsCount, splitsCount, wheelCount] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS count FROM planner_goals WHERE user_id = $1`, [userId]),
    pool.query(`SELECT COUNT(*)::int AS count FROM planner_workout_splits WHERE user_id = $1`, [userId]),
    pool.query(`SELECT COUNT(*)::int AS count FROM planner_wheel_ratings WHERE user_id = $1`, [userId]),
  ]);

  if ((goalsCount.rows[0]?.count || 0) === 0) {
    for (const g of PLANNER_DEFAULT_GOALS) {
      await pool.query(
        `INSERT INTO planner_goals (
           user_id, goal_key, area_key, title, kind, target_value, current_value, unit, is_secret, sort_order
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [userId, g.goal_key, g.area_key, g.title, g.kind, g.target_value, g.current_value, g.unit, g.is_secret, g.sort_order],
      );
    }
  }

  if ((splitsCount.rows[0]?.count || 0) === 0) {
    for (const s of PLANNER_DEFAULT_SPLITS) {
      await pool.query(
        `INSERT INTO planner_workout_splits (user_id, split_key, title, exercises)
         VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (user_id, split_key) DO NOTHING`,
        [userId, s.split_key, s.title, JSON.stringify(s.exercises)],
      );
    }
  }

  if ((wheelCount.rows[0]?.count || 0) === 0) {
    for (const areaKey of PLANNER_AREA_KEYS) {
      await pool.query(
        `INSERT INTO planner_wheel_ratings (user_id, area_key, score)
         VALUES ($1, $2, 6)
         ON CONFLICT (user_id, area_key) DO NOTHING`,
        [userId, areaKey],
      );
    }
  }
}

export function createPlannerRouter({ pool, config, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
  router.use(requireAuth);

  // --- Bootstrap / Home ---
  router.get('/bootstrap', async (req, res) => {
    const userId = req.user.id;
    const today = todayInTz(new Date(), timeZone);
    const { weekStart, weekEnd } = isoWeekBoundsInTz(today, timeZone);

    await ensurePlannerDefaults(pool, userId);

    const [prefsRes, todayEntryRes, todayLogRes, postedRes, weekGymRes, goalsRes, wheelRes, storyRes] =
      await Promise.all([
        pool.query(`SELECT * FROM planner_preferences WHERE user_id = $1`, [userId]),
        pool.query(
          `SELECT * FROM planner_daily_entries WHERE user_id = $1 AND entry_date = $2::date`,
          [userId, today],
        ),
        pool.query(
          `SELECT log_date, water_count, mood_pixel FROM daily_logs WHERE user_id = $1 AND log_date = $2::date`,
          [userId, today],
        ),
        pool.query(
          `SELECT entry_date FROM planner_daily_entries WHERE user_id = $1 AND posted = true ORDER BY entry_date DESC LIMIT 365`,
          [userId],
        ),
        pool.query(
          `SELECT COUNT(*)::int AS count FROM planner_daily_entries
           WHERE user_id = $1 AND entry_date >= $2::date AND entry_date <= $3::date AND gym_done = true`,
          [userId, weekStart, weekEnd],
        ),
        pool.query(
          `SELECT * FROM planner_goals WHERE user_id = $1 ORDER BY sort_order ASC, id ASC`,
          [userId],
        ),
        pool.query(
          `SELECT area_key, score FROM planner_wheel_ratings WHERE user_id = $1`,
          [userId],
        ),
        pool.query(`SELECT * FROM planner_story WHERE user_id = $1`, [userId]),
      ]);

    const wheelRatings = {};
    for (const r of wheelRes.rows) wheelRatings[r.area_key] = r.score;

    const postingStreak = computePostingStreak(
      postedRes.rows.map((r) => r.entry_date),
      today,
    );

    return res.json({
      today,
      weekStart,
      weekEnd,
      preferences: prefsRes.rows[0],
      todayEntry: todayEntryRes.rows[0] || {
        entry_date: today,
        energy: null,
        sleep_hours: null,
        supplements: { iron: false, c: false, pro: false },
        steps: 0,
        reading_pages: 0,
        calm_habits: { nophone: false, journal: false, date: false },
        posted: false,
        one_line: '',
        my_three: [],
        gym_done: false,
      },
      todayLog: todayLogRes.rows[0] || { log_date: today, water_count: 0, mood_pixel: null },
      postingStreak,
      weekGymCount: weekGymRes.rows[0]?.count || 0,
      goals: goalsRes.rows,
      wheel: {
        ratings: wheelRatings,
        average: computeWheelAverage(wheelRatings),
      },
      story: storyRes.rows[0] || { proud_of: '', drained_me: '', becoming: '', swaps: [] },
    });
  });

  // --- Preferences (color world, sound, diet, rest timer, day off, 2026→2027 word) ---
  router.patch('/preferences', async (req, res) => {
    const body = validate(plannerPrefsPatchSchema, req.body || {});
    await pool.query(
      `INSERT INTO planner_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [req.user.id],
    );

    const fields = [];
    const values = [];
    let idx = 1;
    for (const key of ['world', 'sound_enabled', 'diet', 'rest_seconds', 'auto_rest', 'day_off', 'word_from', 'word_to']) {
      if (body[key] !== undefined) {
        fields.push(`${key} = $${idx++}`);
        values.push(body[key]);
      }
    }
    fields.push(`updated_at = now()`);
    values.push(req.user.id);

    const { rows } = await pool.query(
      `UPDATE planner_preferences SET ${fields.join(', ')} WHERE user_id = $${idx} RETURNING *`,
      values,
    );
    return res.json({ preferences: rows[0] });
  });

  // --- Daily extended entries (Water & Mood sync to existing daily_logs) ---
  router.get('/daily', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const defaultFrom = addDaysToDateString(today, -13);
    const from = req.query.from ? validate(dateStringSchema, req.query.from) : defaultFrom;
    const to = req.query.to ? validate(dateStringSchema, req.query.to) : today;

    const [entriesRes, logsRes, postedRes] = await Promise.all([
      pool.query(
        `SELECT * FROM planner_daily_entries
         WHERE user_id = $1 AND entry_date >= $2::date AND entry_date <= $3::date
         ORDER BY entry_date ASC`,
        [req.user.id, from, to],
      ),
      pool.query(
        `SELECT log_date, water_count, mood_pixel FROM daily_logs
         WHERE user_id = $1 AND log_date >= $2::date AND log_date <= $3::date
         ORDER BY log_date ASC`,
        [req.user.id, from, to],
      ),
      pool.query(
        `SELECT entry_date FROM planner_daily_entries WHERE user_id = $1 AND posted = true ORDER BY entry_date DESC LIMIT 365`,
        [req.user.id],
      ),
    ]);

    return res.json({
      from,
      to,
      today,
      entries: entriesRes.rows,
      dailyLogs: logsRes.rows,
      postingStreak: computePostingStreak(postedRes.rows.map((r) => r.entry_date), today),
    });
  });

  router.put('/daily/:date', async (req, res) => {
    const date = validate(dateStringSchema, req.params.date);
    const body = validate(plannerDailyPutSchema, req.body || {});

    const result = await withTransaction(pool, async (client) => {
      await client.query(
        `INSERT INTO planner_daily_entries (user_id, entry_date)
         VALUES ($1, $2::date)
         ON CONFLICT (user_id, entry_date) DO NOTHING`,
        [req.user.id, date],
      );

      const curRes = await client.query(
        `SELECT supplements, calm_habits FROM planner_daily_entries
         WHERE user_id = $1 AND entry_date = $2::date FOR UPDATE`,
        [req.user.id, date],
      );
      const cur = curRes.rows[0] || {};

      const sets = [];
      const values = [];
      let idx = 1;

      if (body.energy !== undefined) {
        sets.push(`energy = $${idx++}`);
        values.push(body.energy);
      }
      if (body.sleep_hours !== undefined) {
        sets.push(`sleep_hours = $${idx++}`);
        values.push(body.sleep_hours);
      }
      if (body.supplements !== undefined) {
        const mergedSupp = { iron: false, c: false, pro: false, ...(cur.supplements || {}), ...body.supplements };
        sets.push(`supplements = $${idx++}::jsonb`);
        values.push(JSON.stringify(mergedSupp));
      }
      if (body.steps !== undefined) {
        sets.push(`steps = $${idx++}`);
        values.push(body.steps);
      }
      if (body.reading_pages !== undefined) {
        sets.push(`reading_pages = $${idx++}`);
        values.push(body.reading_pages);
      }
      if (body.calm_habits !== undefined || (body.one_line !== undefined && body.one_line.trim().length > 0)) {
        const mergedCalm = {
          nophone: false,
          journal: false,
          date: false,
          ...(cur.calm_habits || {}),
          ...(body.calm_habits || {}),
          ...(body.one_line !== undefined && body.one_line.trim().length > 0 ? { journal: true } : {}),
        };
        sets.push(`calm_habits = $${idx++}::jsonb`);
        values.push(JSON.stringify(mergedCalm));
      }
      if (body.posted !== undefined) {
        sets.push(`posted = $${idx++}`);
        values.push(body.posted);
      }
      if (body.one_line !== undefined) {
        sets.push(`one_line = $${idx++}`);
        values.push(body.one_line);
      }
      if (body.my_three !== undefined) {
        sets.push(`my_three = $${idx++}::jsonb`);
        values.push(JSON.stringify(body.my_three));
      }
      if (body.gym_done !== undefined) {
        sets.push(`gym_done = $${idx++}`);
        values.push(body.gym_done);
      }
      sets.push(`updated_at = now()`);
      values.push(req.user.id, date);

      const entryRes = await client.query(
        `UPDATE planner_daily_entries
         SET ${sets.join(', ')}
         WHERE user_id = $${idx++} AND entry_date = $${idx}::date
         RETURNING *`,
        values,
      );

      // Sync water & mood directly into existing daily_logs table (single source of truth)
      let dailyLog;
      if (body.water_count !== undefined || body.mood_pixel !== undefined) {
        await client.query(
          `INSERT INTO daily_logs (user_id, log_date)
           VALUES ($1, $2::date)
           ON CONFLICT (user_id, log_date) DO NOTHING`,
          [req.user.id, date],
        );
        const lSets = [];
        const lVals = [];
        let lIdx = 1;
        if (body.water_count !== undefined) {
          lSets.push(`water_count = $${lIdx++}`);
          lVals.push(body.water_count);
        }
        if (body.mood_pixel !== undefined) {
          const normalizedMood = body.mood_pixel === '' ? null : body.mood_pixel;
          lSets.push(`mood_pixel = $${lIdx++}`);
          lVals.push(normalizedMood);
        }
        lVals.push(req.user.id, date);
        const lRes = await client.query(
          `UPDATE daily_logs SET ${lSets.join(', ')}
           WHERE user_id = $${lIdx++} AND log_date = $${lIdx}::date
           RETURNING log_date, water_count, mood_pixel`,
          lVals,
        );
        dailyLog = lRes.rows[0];
      } else {
        const lRes = await client.query(
          `SELECT log_date, water_count, mood_pixel FROM daily_logs
           WHERE user_id = $1 AND log_date = $2::date`,
          [req.user.id, date],
        );
        dailyLog = lRes.rows[0] || { log_date: date, water_count: 0, mood_pixel: null };
      }

      return { entry: entryRes.rows[0], dailyLog };
    });

    return res.json(result);
  });

  // --- Year in Pixels ---
  router.get('/pixels', async (req, res) => {
    const yearRaw = Number.parseInt(String(req.query.year || '2027'), 10);
    const year = Number.isInteger(yearRaw) && yearRaw >= 2025 && yearRaw <= 2030 ? yearRaw : 2027;
    const from = `${year - 1}-12-20`;
    const to = `${year}-12-31`;

    const [entriesRes, logsRes] = await Promise.all([
      pool.query(
        `SELECT entry_date, sleep_hours, steps, reading_pages, supplements, calm_habits
         FROM planner_daily_entries
         WHERE user_id = $1 AND entry_date >= $2::date AND entry_date <= $3::date`,
        [req.user.id, from, to],
      ),
      pool.query(
        `SELECT log_date, water_count FROM daily_logs
         WHERE user_id = $1 AND log_date >= $2::date AND log_date <= $3::date`,
        [req.user.id, from, to],
      ),
    ]);

    const entryMap = new Map(entriesRes.rows.map((r) => [r.entry_date, r]));
    const logMap = new Map(logsRes.rows.map((r) => [r.log_date, r]));
    const allDates = new Set([...entryMap.keys(), ...logMap.keys()]);

    const pixels = {};
    for (const d of allDates) {
      const e = entryMap.get(d) || {};
      const l = logMap.get(d) || {};
      pixels[d] = computePlannerDayScore({
        waterCount: l.water_count || 0,
        sleepHours: e.sleep_hours ?? null,
        steps: e.steps || 0,
        readingPages: e.reading_pages || 0,
        supplements: e.supplements,
        calmHabits: e.calm_habits,
      });
    }

    return res.json({ year, from, to, pixels });
  });

  // --- Week Time-Blocks & Later List ---
  router.get('/week', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const weekStart = req.query.weekStart
      ? validate(dateStringSchema, req.query.weekStart)
      : isoWeekBoundsInTz(today, timeZone).weekStart;
    const weekDates = getWeekDates(weekStart);

    const [blocksRes, laterRes, dailyRes, logsRes] = await Promise.all([
      pool.query(
        `SELECT * FROM planner_time_blocks
         WHERE user_id = $1 AND (week_start = $2::date OR is_recurring = true)
         ORDER BY day_index ASC, start_min ASC`,
        [req.user.id, weekStart],
      ),
      pool.query(
        `SELECT * FROM planner_later_items
         WHERE user_id = $1
         ORDER BY is_done ASC, created_at DESC
         LIMIT 100`,
        [req.user.id],
      ),
      pool.query(
        `SELECT entry_date, sleep_hours, steps, reading_pages, gym_done, posted
         FROM planner_daily_entries
         WHERE user_id = $1 AND entry_date >= $2::date AND entry_date <= $3::date`,
        [req.user.id, weekDates[0], weekDates[6]],
      ),
      pool.query(
        `SELECT log_date, water_count FROM daily_logs
         WHERE user_id = $1 AND log_date >= $2::date AND log_date <= $3::date`,
        [req.user.id, weekDates[0], weekDates[6]],
      ),
    ]);

    return res.json({
      weekStart,
      weekDates,
      blocks: blocksRes.rows,
      later: laterRes.rows,
      dailyStats: dailyRes.rows,
      waterLogs: logsRes.rows,
    });
  });

  router.post('/blocks', async (req, res) => {
    const body = validate(plannerBlockCreateSchema, req.body || {});
    const { rows } = await pool.query(
      `INSERT INTO planner_time_blocks (
         user_id, week_start, title, day_index, start_min, duration_min,
         area_key, is_recurring, recurrence_days
       ) VALUES ($1,$2::date,$3,$4,$5,$6,$7,$8,$9::jsonb)
       RETURNING *`,
      [
        req.user.id,
        body.is_recurring ? null : body.week_start || null,
        body.title,
        body.day_index,
        body.start_min,
        body.duration_min,
        body.area_key,
        body.is_recurring,
        JSON.stringify(body.recurrence_days),
      ],
    );
    return res.status(201).json({ block: rows[0] });
  });

  router.patch('/blocks/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(plannerBlockPatchSchema, req.body || {});

    const curRes = await pool.query(
      `SELECT done_weeks FROM planner_time_blocks WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    if (!curRes.rows[0]) throw new AppError(404, 'Time block not found');

    const sets = [];
    const values = [];
    let idx = 1;
    for (const key of ['title', 'day_index', 'start_min', 'duration_min', 'area_key', 'is_done']) {
      if (body[key] !== undefined) {
        sets.push(`${key} = $${idx++}`);
        values.push(body[key]);
      }
    }
    if (body.week_key !== undefined && body.week_done !== undefined) {
      const doneWeeks = { ...(curRes.rows[0].done_weeks || {}), [body.week_key]: body.week_done };
      sets.push(`done_weeks = $${idx++}::jsonb`);
      values.push(JSON.stringify(doneWeeks));
    }
    sets.push(`updated_at = now()`);
    values.push(id, req.user.id);

    const { rows } = await pool.query(
      `UPDATE planner_time_blocks SET ${sets.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING *`,
      values,
    );
    return res.json({ block: rows[0] });
  });

  router.delete('/blocks/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query(
      `DELETE FROM planner_time_blocks WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    if (rowCount === 0) throw new AppError(404, 'Time block not found');
    return res.status(204).end();
  });

  // Brain dump sorter ("Clear your head")
  router.post('/blocks/sort', async (req, res) => {
    const schema = z.object({
      text: z.string().trim().min(1).max(4000),
      week_start: dateStringSchema.optional(),
    });
    const body = validate(schema, req.body || {});
    const today = todayInTz(new Date(), timeZone);
    const weekStart = body.week_start || isoWeekBoundsInTz(today, timeZone).weekStart;
    const todayDayIndex = getMondayDayIndex(today);

    const lines = body.text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 20);

    const curEntryRes = await pool.query(
      `SELECT my_three FROM planner_daily_entries WHERE user_id = $1 AND entry_date = $2::date`,
      [req.user.id, today],
    );
    const myThree = Array.isArray(curEntryRes.rows[0]?.my_three) ? [...curEntryRes.rows[0].my_three] : [];

    const createdBlocks = [];
    const addedThree = [];
    const addedLater = [];

    for (const line of lines) {
      const parsed = parseBrainDumpLine(line, { todayDayIndex });
      if (!parsed) continue;
      if (parsed.destination === 'block') {
        if (parsed.isRecurring) {
          const { rows } = await pool.query(
            `INSERT INTO planner_time_blocks (
               user_id, week_start, title, day_index, start_min, duration_min,
               area_key, is_recurring, recurrence_days
             ) VALUES ($1, NULL, $2, $3, $4, $5, $6, true, $7::jsonb)
             RETURNING *`,
            [
              req.user.id,
              parsed.title,
              parsed.dayIndices[0],
              parsed.startMin,
              parsed.durationMin,
              parsed.areaKey,
              JSON.stringify(parsed.dayIndices),
            ],
          );
          createdBlocks.push(rows[0]);
        } else {
          for (const dIdx of parsed.dayIndices) {
            const { rows } = await pool.query(
              `INSERT INTO planner_time_blocks (
                 user_id, week_start, title, day_index, start_min, duration_min, area_key, is_recurring
               ) VALUES ($1, $2::date, $3, $4, $5, $6, $7, false)
               RETURNING *`,
              [req.user.id, weekStart, parsed.title, dIdx, parsed.startMin, parsed.durationMin, parsed.areaKey],
            );
            createdBlocks.push(rows[0]);
          }
        }
      } else if (myThree.length < 3) {
        const item = { text: parsed.title, done: false };
        myThree.push(item);
        addedThree.push(item);
      } else {
        const { rows } = await pool.query(
          `INSERT INTO planner_later_items (user_id, text) VALUES ($1, $2) RETURNING *`,
          [req.user.id, parsed.title],
        );
        addedLater.push(rows[0]);
      }
    }

    if (addedThree.length > 0) {
      await pool.query(
        `INSERT INTO planner_daily_entries (user_id, entry_date, my_three)
         VALUES ($1, $2::date, $3::jsonb)
         ON CONFLICT (user_id, entry_date) DO UPDATE SET my_three = EXCLUDED.my_three, updated_at = now()`,
        [req.user.id, today, JSON.stringify(myThree)],
      );
    }

    return res.status(201).json({
      createdBlocks,
      addedThree,
      addedLater,
      myThree,
    });
  });

  router.post('/later', async (req, res) => {
    const body = validate(z.object({ text: z.string().trim().min(1).max(240) }), req.body || {});
    const { rows } = await pool.query(
      `INSERT INTO planner_later_items (user_id, text) VALUES ($1, $2) RETURNING *`,
      [req.user.id, body.text],
    );
    return res.status(201).json({ item: rows[0] });
  });

  router.patch('/later/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(z.object({ is_done: z.boolean() }), req.body || {});
    const { rows } = await pool.query(
      `UPDATE planner_later_items SET is_done = $1 WHERE id = $2 AND user_id = $3 RETURNING *`,
      [body.is_done, id, req.user.id],
    );
    if (!rows[0]) throw new AppError(404, 'Item not found');
    return res.json({ item: rows[0] });
  });

  router.delete('/later/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query(
      `DELETE FROM planner_later_items WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    if (rowCount === 0) throw new AppError(404, 'Item not found');
    return res.status(204).end();
  });

  // --- Food / Meal Planner & Shopping List ---
  router.get('/food', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const weekStart = req.query.weekStart
      ? validate(dateStringSchema, req.query.weekStart)
      : isoWeekBoundsInTz(today, timeZone).weekStart;
    const weekDates = getWeekDates(weekStart);

    const [mealsRes, shopRes, prefsRes] = await Promise.all([
      pool.query(
        `SELECT * FROM planner_meals
         WHERE user_id = $1 AND meal_date >= $2::date AND meal_date <= $3::date
         ORDER BY meal_date ASC`,
        [req.user.id, weekDates[0], weekDates[6]],
      ),
      pool.query(
        `SELECT * FROM planner_shopping_items
         WHERE user_id = $1 AND week_start = $2::date
         ORDER BY is_extra ASC, label ASC`,
        [req.user.id, weekStart],
      ),
      pool.query(`SELECT diet FROM planner_preferences WHERE user_id = $1`, [req.user.id]),
    ]);

    const autoIngredients = buildShoppingListFromMeals(mealsRes.rows, PLANNER_DEFAULT_FOOD);
    return res.json({
      weekStart,
      weekDates,
      diet: prefsRes.rows[0]?.diet || 'all',
      catalog: PLANNER_DEFAULT_FOOD,
      meals: mealsRes.rows,
      ironBoostCount: countIronBoostMeals(mealsRes.rows),
      autoIngredients,
      shoppingItems: shopRes.rows,
    });
  });

  router.put('/meals/:date/:slot', async (req, res) => {
    const mealDate = validate(dateStringSchema, req.params.date);
    const slot = validate(z.enum(['breakfast', 'lunch', 'snack', 'dinner']), req.params.slot);
    const body = validate(plannerMealPutSchema, req.body || {});

    if (!body.label) {
      await pool.query(
        `DELETE FROM planner_meals WHERE user_id = $1 AND meal_date = $2::date AND slot = $3`,
        [req.user.id, mealDate, slot],
      );
      return res.status(204).end();
    }

    const { rows } = await pool.query(
      `INSERT INTO planner_meals (user_id, meal_date, slot, label, tags, eaten, updated_at)
       VALUES ($1, $2::date, $3, $4, $5::jsonb, $6, now())
       ON CONFLICT (user_id, meal_date, slot)
       DO UPDATE SET label = EXCLUDED.label, tags = EXCLUDED.tags,
                     eaten = COALESCE($7, planner_meals.eaten), updated_at = now()
       RETURNING *`,
      [
        req.user.id,
        mealDate,
        slot,
        body.label,
        JSON.stringify(body.tags),
        body.eaten ?? false,
        body.eaten ?? null,
      ],
    );
    return res.json({ meal: rows[0] });
  });

  router.post('/food/auto-plan', async (req, res) => {
    const body = validate(
      z.object({
        week_start: dateStringSchema.optional(),
        diet: z.enum(['veg', 'egg', 'all']).optional(),
      }),
      req.body || {},
    );
    const today = todayInTz(new Date(), timeZone);
    const weekStart = body.week_start || isoWeekBoundsInTz(today, timeZone).weekStart;
    const prefsRes = await pool.query(`SELECT diet FROM planner_preferences WHERE user_id = $1`, [req.user.id]);
    const diet = body.diet || prefsRes.rows[0]?.diet || 'all';
    const weekDates = getWeekDates(weekStart);
    const plan = buildAutoWeekMeals(weekDates, diet, PLANNER_DEFAULT_FOOD);

    await withTransaction(pool, async (client) => {
      for (const m of plan) {
        await client.query(
          `INSERT INTO planner_meals (user_id, meal_date, slot, label, tags, eaten, updated_at)
           VALUES ($1, $2::date, $3, $4, $5::jsonb, false, now())
           ON CONFLICT (user_id, meal_date, slot)
           DO UPDATE SET label = EXCLUDED.label, tags = EXCLUDED.tags, updated_at = now()`,
          [req.user.id, m.meal_date, m.slot, m.label, JSON.stringify(m.tags)],
        );
      }
    });

    return res.json({ ok: true, count: plan.length, diet });
  });

  router.post('/shopping', async (req, res) => {
    const body = validate(
      z.object({
        week_start: dateStringSchema,
        label: z.string().trim().min(1).max(120),
        is_extra: z.boolean().default(true),
        checked: z.boolean().default(false),
      }),
      req.body || {},
    );
    const { rows } = await pool.query(
      `INSERT INTO planner_shopping_items (user_id, week_start, label, is_extra, checked)
       VALUES ($1, $2::date, $3, $4, $5)
       ON CONFLICT (user_id, week_start, label)
       DO UPDATE SET checked = EXCLUDED.checked
       RETURNING *`,
      [req.user.id, body.week_start, body.label, body.is_extra, body.checked],
    );
    return res.status(201).json({ item: rows[0] });
  });

  router.patch('/shopping/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(z.object({ checked: z.boolean() }), req.body || {});
    const { rows } = await pool.query(
      `UPDATE planner_shopping_items SET checked = $1 WHERE id = $2 AND user_id = $3 RETURNING *`,
      [body.checked, id, req.user.id],
    );
    if (!rows[0]) throw new AppError(404, 'Shopping item not found');
    return res.json({ item: rows[0] });
  });

  router.delete('/shopping/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query(
      `DELETE FROM planner_shopping_items WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    if (rowCount === 0) throw new AppError(404, 'Shopping item not found');
    return res.status(204).end();
  });

  // --- Workouts ---
  router.get('/workouts', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const logDate = req.query.date ? validate(dateStringSchema, req.query.date) : today;
    await ensurePlannerDefaults(pool, req.user.id);

    const [splitsRes, todayLogsRes, prevLogsRes] = await Promise.all([
      pool.query(
        `SELECT split_key, title, exercises, updated_at
         FROM planner_workout_splits
         WHERE user_id = $1
         ORDER BY split_key ASC`,
        [req.user.id],
      ),
      pool.query(
        `SELECT * FROM planner_workout_logs
         WHERE user_id = $1 AND log_date = $2::date`,
        [req.user.id, logDate],
      ),
      pool.query(
        `SELECT split_key, log_date, weights_kg
         FROM planner_workout_logs
         WHERE user_id = $1 AND log_date < $2::date
         ORDER BY log_date DESC
         LIMIT 20`,
        [req.user.id, logDate],
      ),
    ]);

    const lastWeightsBySplit = {};
    for (const row of prevLogsRes.rows) {
      if (!lastWeightsBySplit[row.split_key] && row.weights_kg) {
        lastWeightsBySplit[row.split_key] = { log_date: row.log_date, weights_kg: row.weights_kg };
      }
    }

    return res.json({
      date: logDate,
      splits: splitsRes.rows,
      logs: todayLogsRes.rows,
      lastWeightsBySplit,
    });
  });

  router.put('/splits/:splitKey', async (req, res) => {
    const splitKey = validate(z.enum(['A', 'B', 'C', 'D']), req.params.splitKey);
    const body = validate(plannerWorkoutSplitPutSchema, req.body || {});
    const { rows } = await pool.query(
      `INSERT INTO planner_workout_splits (user_id, split_key, title, exercises, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, now())
       ON CONFLICT (user_id, split_key)
       DO UPDATE SET title = EXCLUDED.title, exercises = EXCLUDED.exercises, updated_at = now()
       RETURNING *`,
      [req.user.id, splitKey, body.title, JSON.stringify(body.exercises)],
    );
    return res.json({ split: rows[0] });
  });

  router.put('/logs/:date/:splitKey', async (req, res) => {
    const logDate = validate(dateStringSchema, req.params.date);
    const splitKey = validate(z.enum(['A', 'B', 'C', 'D']), req.params.splitKey);
    const body = validate(plannerWorkoutLogPutSchema, req.body || {});

    const result = await withTransaction(pool, async (client) => {
      await client.query(
        `INSERT INTO planner_workout_logs (user_id, log_date, split_key)
         VALUES ($1, $2::date, $3)
         ON CONFLICT (user_id, log_date, split_key) DO NOTHING`,
        [req.user.id, logDate, splitKey],
      );
      const curRes = await client.query(
        `SELECT sets_done, weights_kg FROM planner_workout_logs
         WHERE user_id = $1 AND log_date = $2::date AND split_key = $3 FOR UPDATE`,
        [req.user.id, logDate, splitKey],
      );
      const cur = curRes.rows[0] || {};

      const sets = [];
      const values = [];
      let idx = 1;
      if (body.warmup !== undefined) {
        sets.push(`warmup = $${idx++}::jsonb`);
        values.push(JSON.stringify(body.warmup));
      }
      if (body.sets_done !== undefined) {
        sets.push(`sets_done = $${idx++}::jsonb`);
        values.push(JSON.stringify({ ...(cur.sets_done || {}), ...body.sets_done }));
      }
      if (body.weights_kg !== undefined) {
        sets.push(`weights_kg = $${idx++}::jsonb`);
        values.push(JSON.stringify({ ...(cur.weights_kg || {}), ...body.weights_kg }));
      }
      if (body.completed !== undefined) {
        sets.push(`completed = $${idx++}`);
        values.push(body.completed);
        sets.push(body.completed ? `completed_at = now()` : `completed_at = NULL`);
      }
      sets.push(`updated_at = now()`);
      values.push(req.user.id, logDate, splitKey);

      const { rows } = await client.query(
        `UPDATE planner_workout_logs SET ${sets.join(', ')}
         WHERE user_id = $${idx++} AND log_date = $${idx++}::date AND split_key = $${idx}
         RETURNING *`,
        values,
      );

      // Sync gym completion to daily entry for weekly dumbbells
      if (body.completed === true) {
        await client.query(
          `INSERT INTO planner_daily_entries (user_id, entry_date, gym_done)
           VALUES ($1, $2::date, true)
           ON CONFLICT (user_id, entry_date) DO UPDATE SET gym_done = true, updated_at = now()`,
          [req.user.id, logDate],
        );
      }

      return rows[0];
    });

    return res.json({ log: result });
  });

  // --- Life Wheel (8 areas) ---
  router.get('/wheel', async (req, res) => {
    await ensurePlannerDefaults(pool, req.user.id);
    const { rows } = await pool.query(
      `SELECT area_key, score, updated_at FROM planner_wheel_ratings WHERE user_id = $1`,
      [req.user.id],
    );
    const ratings = {};
    for (const r of rows) ratings[r.area_key] = r.score;
    return res.json({
      ratings,
      average: computeWheelAverage(ratings),
    });
  });

  router.put('/wheel/:areaKey', async (req, res) => {
    const areaKey = validate(z.enum(PLANNER_AREA_KEYS), req.params.areaKey);
    const body = validate(z.object({ score: z.number().int().min(1).max(10) }), req.body || {});
    await pool.query(
      `INSERT INTO planner_wheel_ratings (user_id, area_key, score, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (user_id, area_key) DO UPDATE SET score = EXCLUDED.score, updated_at = now()`,
      [req.user.id, areaKey, body.score],
    );
    const { rows } = await pool.query(
      `SELECT area_key, score FROM planner_wheel_ratings WHERE user_id = $1`,
      [req.user.id],
    );
    const ratings = {};
    for (const r of rows) ratings[r.area_key] = r.score;
    return res.json({
      ratings,
      average: computeWheelAverage(ratings),
    });
  });

  // --- Goals & Chapters (12-goal additive system) ---
  router.get('/goals', async (req, res) => {
    await ensurePlannerDefaults(pool, req.user.id);
    const { rows } = await pool.query(
      `SELECT * FROM planner_goals WHERE user_id = $1 ORDER BY sort_order ASC, id ASC`,
      [req.user.id],
    );
    return res.json({ goals: rows });
  });

  router.post('/goals', async (req, res) => {
    const body = validate(plannerGoalCreateSchema, req.body || {});
    const { rows } = await pool.query(
      `INSERT INTO planner_goals (
         user_id, area_key, title, kind, target_value, current_value, unit, is_secret, sort_order
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8, 99)
       RETURNING *`,
      [req.user.id, body.area_key, body.title, body.kind, body.target_value, body.current_value, body.unit, body.is_secret],
    );
    return res.status(201).json({ goal: rows[0] });
  });

  router.patch('/goals/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(plannerGoalPatchSchema, req.body || {});

    const curRes = await pool.query(
      `SELECT chapters FROM planner_goals WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    if (!curRes.rows[0]) throw new AppError(404, 'Planner goal not found');

    const sets = [];
    const values = [];
    let idx = 1;
    for (const key of ['title', 'target_value', 'current_value', 'unit', 'is_secret']) {
      if (body[key] !== undefined) {
        sets.push(`${key} = $${idx++}`);
        values.push(body[key]);
      }
    }
    if (body.chapters !== undefined) {
      const merged = {
        ch1: false,
        ch2: false,
        ch3: false,
        ch4: false,
        ...(curRes.rows[0].chapters || {}),
        ...body.chapters,
      };
      sets.push(`chapters = $${idx++}::jsonb`);
      values.push(JSON.stringify(merged));
    }
    sets.push(`updated_at = now()`);
    values.push(id, req.user.id);

    const { rows } = await pool.query(
      `UPDATE planner_goals SET ${sets.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING *`,
      values,
    );
    return res.json({ goal: rows[0] });
  });

  router.delete('/goals/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query(
      `DELETE FROM planner_goals WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    if (rowCount === 0) throw new AppError(404, 'Planner goal not found');
    return res.status(204).end();
  });

  // --- Story (2026→2027 reflection) ---
  router.get('/story', async (req, res) => {
    await ensurePlannerDefaults(pool, req.user.id);
    const { rows } = await pool.query(`SELECT * FROM planner_story WHERE user_id = $1`, [req.user.id]);
    return res.json({ story: rows[0] });
  });

  router.put('/story', async (req, res) => {
    const body = validate(plannerStoryPutSchema, req.body || {});
    const { rows } = await pool.query(
      `INSERT INTO planner_story (user_id, proud_of, drained_me, becoming, swaps, updated_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, now())
       ON CONFLICT (user_id) DO UPDATE SET
         proud_of = EXCLUDED.proud_of,
         drained_me = EXCLUDED.drained_me,
         becoming = EXCLUDED.becoming,
         swaps = EXCLUDED.swaps,
         updated_at = now()
       RETURNING *`,
      [req.user.id, body.proud_of, body.drained_me, body.becoming, JSON.stringify(body.swaps)],
    );
    return res.json({ story: rows[0] });
  });

  return router;
}
