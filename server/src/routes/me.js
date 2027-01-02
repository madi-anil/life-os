import { Router } from 'express';
import { z } from 'zod';
import {
  DEFAULT_DIARY_PREFERENCES,
  DEFAULT_TIMEZONE,
  DEFAULT_VIBE_PREFS,
  VIBE_FREQUENCIES,
  VIBE_PERSONALITIES,
  addDaysToDateString,
  aiProviderParamSchema,
  aiProviderUpsertSchema,
  aiSettingsPatchSchema,
  normalizeTimeString,
  normalizeUserPreferences,
  themeUpdateSchema,
  todayInTz,
  userPreferencesUpdateSchema,
} from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';
import {
  deleteUserAiProvider,
  getUserAiSettings,
  testUserAiProvider,
  updateUserAiMode,
  upsertUserAiProvider,
} from '../services/aiProvider.js';
import { formatExportMarkdown } from '../services/exportMarkdown.js';

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const vibeCompanionPatchSchema = z.object({
  enabled: z.boolean().optional(),
  personality: z.enum(VIBE_PERSONALITIES, { error: 'Invalid personality' }).optional(),
  frequency: z.enum(VIBE_FREQUENCIES, { error: 'Invalid frequency' }).optional(),
  quietStart: z.string().regex(hhmmRegex, { error: 'Use HH:MM format' }).optional(),
  quietEnd: z.string().regex(hhmmRegex, { error: 'Use HH:MM format' }).optional(),
  absenceAlertsEnabled: z.boolean().optional(),
  customLines: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
});

export function createMeRouter({ pool, config, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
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

  router.patch('/preferences', async (req, res) => {
    const rawBody =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const hasVibeUpdate =
      Object.prototype.hasOwnProperty.call(rawBody, 'vibeCompanion') &&
      rawBody.vibeCompanion !== undefined;
    const hasCoreUpdate =
      rawBody.waterReminder !== undefined ||
      rawBody.bathReminder !== undefined ||
      rawBody.diary !== undefined ||
      rawBody.backgroundStyle !== undefined ||
      rawBody.surfaceStyle !== undefined ||
      rawBody.motionLevel !== undefined ||
      rawBody.density !== undefined ||
      rawBody.todayCardOrder !== undefined ||
      rawBody.todayHiddenCards !== undefined ||
      rawBody.minimalSolidPrior !== undefined;
    const vibePatch = hasVibeUpdate
      ? validate(vibeCompanionPatchSchema, rawBody.vibeCompanion)
      : null;
    const body =
      hasCoreUpdate || !hasVibeUpdate ? validate(userPreferencesUpdateSchema, rawBody) : {};

    const updated = await withTransaction(pool, async (client) => {
      const existingRes = await client.query(
        'SELECT preferences FROM users WHERE id = $1 FOR UPDATE',
        [req.user.id],
      );
      if (!existingRes.rows[0]) {
        throw new AppError(404, 'User not found');
      }

      const rawPrefs =
        existingRes.rows[0].preferences &&
        typeof existingRes.rows[0].preferences === 'object' &&
        !Array.isArray(existingRes.rows[0].preferences)
          ? existingRes.rows[0].preferences
          : {};
      const current = normalizeUserPreferences(rawPrefs);
      const nextWater = body.waterReminder
        ? { ...current.waterReminder, ...body.waterReminder }
        : current.waterReminder;

      if (nextWater.endTime <= nextWater.startTime) {
        throw new AppError(400, 'Validation failed', {
          endTime: 'End time must be after start time',
        });
      }

      const nextBath = body.bathReminder
        ? { ...current.bathReminder, ...body.bathReminder }
        : current.bathReminder;

      const nextDiary = body.diary
        ? { ...DEFAULT_DIARY_PREFERENCES, ...(current.diary || {}), ...body.diary }
        : current.diary;

      const preserved = {};
      for (const [key, value] of Object.entries(rawPrefs)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
        preserved[key] = value;
      }

      const existingVibe =
        rawPrefs.vibeCompanion &&
        typeof rawPrefs.vibeCompanion === 'object' &&
        !Array.isArray(rawPrefs.vibeCompanion)
          ? rawPrefs.vibeCompanion
          : null;

      const nextVibe = vibePatch
        ? {
            ...DEFAULT_VIBE_PREFS,
            customLines: [],
            ...(existingVibe || {}),
            ...vibePatch,
          }
        : existingVibe;

      const coreInput = {
        waterReminder: nextWater,
        bathReminder: nextBath,
        ...(nextDiary ? { diary: nextDiary } : {}),
      };

      for (const key of [
        'backgroundStyle',
        'surfaceStyle',
        'motionLevel',
        'density',
        'todayCardOrder',
        'todayHiddenCards',
      ]) {
        const val = body[key] !== undefined ? body[key] : preserved[key];
        if (val !== undefined) {
          coreInput[key] = val;
        }
      }

      if (body.minimalSolidPrior === null) {
        delete preserved.minimalSolidPrior;
      } else if (body.minimalSolidPrior !== undefined) {
        coreInput.minimalSolidPrior = {
          ...(preserved.minimalSolidPrior &&
          typeof preserved.minimalSolidPrior === 'object' &&
          !Array.isArray(preserved.minimalSolidPrior)
            ? preserved.minimalSolidPrior
            : {}),
          ...body.minimalSolidPrior,
        };
      } else if (preserved.minimalSolidPrior !== undefined) {
        coreInput.minimalSolidPrior = preserved.minimalSolidPrior;
      }

      const merged = {
        ...preserved,
        ...normalizeUserPreferences(coreInput),
        ...(nextVibe ? { vibeCompanion: nextVibe } : {}),
      };

      const { rows } = await client.query(
        `UPDATE users SET preferences = $1::jsonb WHERE id = $2
         RETURNING preferences`,
        [JSON.stringify(merged), req.user.id],
      );
      const savedPrefs = rows[0].preferences;
      const normalized = normalizeUserPreferences(savedPrefs);
      return {
        ...normalized,
        ...(savedPrefs &&
        typeof savedPrefs.vibeCompanion === 'object' &&
        savedPrefs.vibeCompanion !== null &&
        !Array.isArray(savedPrefs.vibeCompanion)
          ? { vibeCompanion: savedPrefs.vibeCompanion }
          : {}),
        ...(savedPrefs && Array.isArray(savedPrefs.navHiddenModules)
          ? { navHiddenModules: savedPrefs.navHiddenModules }
          : {}),
      };
    });

    return res.json({ preferences: updated });
  });

  router.get('/carry-over', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const yesterday = addDaysToDateString(today, -1);

    const [tasksRes, habitsRes, icksRes] = await Promise.all([
      pool.query(
        `SELECT id, title, on_board, status, task_date, start_time, end_time,
                duration_min, energy_level, goal_id, created_at
         FROM tasks
         WHERE user_id = $1
           AND task_date = $2::date
           AND status <> 'DONE'
         ORDER BY start_time ASC NULLS LAST, created_at ASC`,
        [req.user.id, yesterday],
      ),
      pool.query(
        `SELECT h.id, h.title, h.target_per_week, h.goal_id, h.created_at
         FROM habits h
         WHERE h.user_id = $1
           AND h.is_active = true
           AND NOT EXISTS (
             SELECT 1 FROM habit_logs hl
             WHERE hl.habit_id = h.id
               AND hl.user_id = $1
               AND hl.log_date = $2::date
           )
         ORDER BY h.created_at ASC`,
        [req.user.id, yesterday],
      ),
      pool.query(
        `SELECT i.id, i.title, i.counter_goal, i.reason_why, i.created_at
         FROM ick_items i
         WHERE i.user_id = $1
           AND i.is_active = true
           AND NOT EXISTS (
             SELECT 1 FROM ick_events ie
             WHERE ie.ick_id = i.id
               AND ie.user_id = $1
               AND ie.event_type = 'PLEDGE'
               AND ie.event_date = $2::date
           )
         ORDER BY i.created_at DESC`,
        [req.user.id, yesterday],
      ),
    ]);

    const tasks = tasksRes.rows.map((row) => ({
      ...row,
      start_time: normalizeTimeString(row.start_time),
      end_time: normalizeTimeString(row.end_time),
    }));

    const habits = habitsRes.rows.filter(
      (h) => todayInTz(new Date(h.created_at), timeZone) <= yesterday,
    );
    const icks = icksRes.rows.filter(
      (i) => todayInTz(new Date(i.created_at), timeZone) <= yesterday,
    );

    return res.json({
      today,
      yesterday,
      tasks,
      habits,
      icks,
      total_count: tasks.length + habits.length + icks.length,
    });
  });

  router.get('/export', async (req, res) => {
    const rawFormat =
      req.query.format === undefined ? 'json' : String(req.query.format).toLowerCase();
    if (rawFormat !== 'json' && rawFormat !== 'md') {
      throw new AppError(400, 'Use format=json or format=md');
    }

    const userId = req.user.id;
    const [
      userRes,
      goalsRes,
      habitsRes,
      habitLogsRes,
      icksRes,
      ickEventsRes,
      visionRes,
      visionMultiRes,
      visionTemplatesRes,
      tasksRes,
      logsRes,
      expensesRes,
      budgetsRes,
      recurringBillsRes,
      creditCardsRes,
      loanEmisRes,
      savingsGoalsRes,
      circleSharesRes,
      diaryEntriesRes,
      workspaceEventsRes,
      workspaceContactsRes,
      workspaceFormsRes,
      yearTrackerEntriesRes,
      yearTrackerConfigsRes,
      wardrobeItemsRes,
      wardrobeOutfitsRes,
      wardrobePlansRes,
      wardrobePackingListsRes,
      importantDaysRes,
      aiConversationsRes,
      aiDocumentsRes,
      plannerPrefsRes,
      plannerDailyRes,
      plannerGoalsRes,
      plannerWheelRes,
      plannerStoryRes,
    ] = await Promise.all([
      pool.query(
        `SELECT id, username, name, role, theme_mode, preferences, last_login_at, created_at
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
        `SELECT id, title, template_id, anchor_quote, palette, areas, wallpaper_mode,
                profile, north_star, style_line, master_image_prompt, created_at, updated_at
           FROM vision_multi_boards WHERE user_id = $1 ORDER BY updated_at DESC`,
        [userId],
      ),
      pool.query(
        `SELECT id, name, mood, palette, areas, questions, created_at
           FROM vision_templates WHERE user_id = $1 ORDER BY created_at DESC`,
        [userId],
      ),
      pool.query(
        `SELECT id, ick_id, goal_id, title, on_board, status, task_date, start_time, end_time,
                  duration_min, energy_level, created_at, updated_at
           FROM tasks WHERE user_id = $1 ORDER BY created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, log_date, water_count, mood_pixel, focus_minutes, bath_done, extra_data,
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
        `SELECT id, name, last4, credit_limit, current_balance, due_day, statement_day,
                is_active, created_at
           FROM credit_cards WHERE user_id = $1 AND is_active = true ORDER BY created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, title, principal, annual_rate_pct, tenure_months, paid_months, emi_amount, due_day,
                is_active, created_at
           FROM loan_emis WHERE user_id = $1 AND is_active = true ORDER BY created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, title, target_amount, current_amount, target_date, monthly_contribution, is_active, created_at
           FROM savings_goals WHERE user_id = $1 ORDER BY created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, week_start, task_completion_pct, habit_strength_pct, win_note, created_at
           FROM weekly_circle_shares WHERE user_id = $1 ORDER BY week_start DESC`,
        [userId],
      ),
      pool.query(
        `SELECT id, entry_date, title, content, template_type, mood_emoji, tags,
                image_url, theme_preset, font_preset, created_at, updated_at
           FROM diary_entries WHERE user_id = $1 ORDER BY entry_date DESC, created_at DESC`,
        [userId],
      ),
      pool.query(
        `SELECT id, title, event_date, all_day, notes, created_at
           FROM workspace_events WHERE user_id = $1 ORDER BY event_date ASC, created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, name, phone, email, relation, notes, created_at
           FROM workspace_contacts WHERE user_id = $1 ORDER BY name ASC, created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, title, category, fields, notes, created_at, updated_at
           FROM workspace_forms WHERE user_id = $1 ORDER BY updated_at DESC`,
        [userId],
      ),
      pool.query(
        `SELECT id, entry_date, area_key, habit_key, value, updated_at
           FROM year_tracker_entries WHERE user_id = $1 ORDER BY entry_date ASC, area_key ASC, habit_key ASC`,
        [userId],
      ),
      pool.query(
        `SELECT year, config, updated_at
           FROM year_tracker_configs WHERE user_id = $1 ORDER BY year ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, name, category, colors, seasons, occasions, brand,
                purchase_price::text AS purchase_price, wear_count, last_worn_at,
                local_image_id, favorite, notes, created_at
           FROM wardrobe_items WHERE user_id = $1 ORDER BY created_at DESC, id DESC`,
        [userId],
      ),
      pool.query(
        `SELECT id, name, item_ids, occasion, notes, layout, created_at
           FROM wardrobe_outfits WHERE user_id = $1 ORDER BY created_at DESC, id DESC`,
        [userId],
      ),
      pool.query(
        `SELECT id, plan_date, outfit_id, item_ids, weather_tag, worn
           FROM wardrobe_plans WHERE user_id = $1 ORDER BY plan_date DESC, id DESC`,
        [userId],
      ),
      pool.query(
        `SELECT id, title, days, weather, items, created_at
           FROM wardrobe_packing_lists WHERE user_id = $1 ORDER BY created_at DESC, id DESC`,
        [userId],
      ),
      pool.query(
        `SELECT id, title, day_date, recurring_yearly, category, note, custom_nudge, created_at
           FROM important_days WHERE user_id = $1 ORDER BY day_date ASC, created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT id, title, model, role_preset, system_instruction, created_at, updated_at
           FROM ai_conversations WHERE user_id = $1 ORDER BY updated_at DESC`,
        [userId],
      ),
      pool.query(
        `SELECT id, filename, mime_type, size_bytes, model, summary_text, structured_json, created_at
           FROM ai_documents WHERE user_id = $1 ORDER BY created_at DESC`,
        [userId],
      ),
      pool.query(`SELECT * FROM planner_preferences WHERE user_id = $1`, [userId]),
      pool.query(
        `SELECT * FROM planner_daily_entries WHERE user_id = $1 ORDER BY entry_date ASC`,
        [userId],
      ),
      pool.query(
        `SELECT * FROM planner_goals WHERE user_id = $1 ORDER BY sort_order ASC`,
        [userId],
      ),
      pool.query(`SELECT area_key, score, updated_at FROM planner_wheel_ratings WHERE user_id = $1`, [
        userId,
      ]),
      pool.query(`SELECT * FROM planner_story WHERE user_id = $1`, [userId]),
    ]);

    const profile = userRes.rows[0]
      ? {
          ...userRes.rows[0],
          preferences: normalizeUserPreferences(userRes.rows[0].preferences),
        }
      : null;

    const today = todayInTz(new Date(), timeZone);
    const payload = {
      exported_at: new Date().toISOString(),
      timezone: timeZone,
      profile,
      goals: goalsRes.rows,
      habits: habitsRes.rows,
      habit_logs: habitLogsRes.rows,
      icks: icksRes.rows,
      ick_events: ickEventsRes.rows,
      vision_boards: visionRes.rows,
      vision_multi_boards: visionMultiRes.rows,
      vision_templates: visionTemplatesRes.rows,
      tasks: tasksRes.rows,
      daily_logs: logsRes.rows,
      expenses: expensesRes.rows,
      budgets: budgetsRes.rows,
      recurring_bills: recurringBillsRes.rows,
      credit_cards: creditCardsRes.rows,
      loan_emis: loanEmisRes.rows,
      savings_goals: savingsGoalsRes.rows,
      weekly_circle_shares: circleSharesRes.rows,
      diary_entries: diaryEntriesRes.rows,
      workspace_events: workspaceEventsRes.rows,
      workspace_contacts: workspaceContactsRes.rows,
      workspace_forms: workspaceFormsRes.rows,
      year_tracker_entries: yearTrackerEntriesRes.rows,
      year_tracker_configs: yearTrackerConfigsRes.rows,
      wardrobe_items: wardrobeItemsRes.rows,
      wardrobe_outfits: wardrobeOutfitsRes.rows,
      wardrobe_plans: wardrobePlansRes.rows,
      wardrobe_packing_lists: wardrobePackingListsRes.rows,
      important_days: importantDaysRes.rows,
      ai_conversations: aiConversationsRes.rows,
      ai_documents: aiDocumentsRes.rows,
      planner_preferences: plannerPrefsRes.rows[0] || null,
      planner_daily_entries: plannerDailyRes.rows,
      planner_goals: plannerGoalsRes.rows,
      planner_wheel_ratings: plannerWheelRes.rows,
      planner_story: plannerStoryRes.rows[0] || null,
    };

    if (rawFormat === 'md') {
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="life-os-export-${today}.md"`);
      return res.send(formatExportMarkdown(payload));
    }

    res.setHeader('Content-Disposition', `attachment; filename="life-os-export-${today}.json"`);
    return res.json(payload);
  });

  // --- Per-User AI Mode & Encrypted Multi-Provider BYOK ---
  router.get('/ai-settings', async (req, res) => {
    const settings = await getUserAiSettings(pool, req.user.id);
    return res.json(settings);
  });

  router.patch('/ai-settings', async (req, res) => {
    const body = validate(aiSettingsPatchSchema, req.body || {});
    const settings = await updateUserAiMode(pool, req.user.id, body.aiMode);
    return res.json(settings);
  });

  router.put('/ai-providers/:provider', async (req, res) => {
    const provider = validate(aiProviderParamSchema, req.params.provider);
    const body = validate(aiProviderUpsertSchema, req.body || {});
    const settings = await upsertUserAiProvider(pool, config, req.user.id, provider, body);
    return res.json(settings);
  });

  router.delete('/ai-providers/:provider', async (req, res) => {
    const provider = validate(aiProviderParamSchema, req.params.provider);
    const settings = await deleteUserAiProvider(pool, req.user.id, provider);
    return res.json(settings);
  });

  router.post('/ai-providers/:provider/test', async (req, res) => {
    const provider = validate(aiProviderParamSchema, req.params.provider);
    const result = await testUserAiProvider(pool, config, req.user.id, provider);
    return res.json(result);
  });

  return router;
}
