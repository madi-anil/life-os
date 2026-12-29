import { Router } from 'express';
import {
  ALLOWED_NAV_MODULES,
  DEFAULT_TIMEZONE,
  PROTECTED_MODULES,
  THEME_MODES,
  lifeOsBlueprintV1Schema,
  todayInTz,
} from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';

const ALLOWED_NAV_SET = new Set(ALLOWED_NAV_MODULES);
const PROTECTED_NAV_SET = new Set(PROTECTED_MODULES);
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const CADENCE_TO_TARGET_PER_WEEK = Object.freeze({
  daily: 7,
  weekdays: 5,
  weekly: 1,
});

const PRIORITY_TO_ENERGY = Object.freeze({
  high: 'high',
  medium: 'medium',
  low: 'low',
});

function toPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean = {};
  for (const [key, entry] of Object.entries(value)) {
    if (DANGEROUS_KEYS.has(key)) continue;
    clean[key] = entry;
  }
  return clean;
}

function sanitizeHiddenModules(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of list) {
    if (typeof entry !== 'string') continue;
    const mod = entry.trim();
    if (!ALLOWED_NAV_SET.has(mod) || PROTECTED_NAV_SET.has(mod) || seen.has(mod)) continue;
    seen.add(mod);
    out.push(mod);
  }
  return out;
}

function sanitizeNavOrder(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of list) {
    if (typeof entry !== 'string') continue;
    const mod = entry.trim();
    if (!ALLOWED_NAV_SET.has(mod) || seen.has(mod)) continue;
    seen.add(mod);
    out.push(mod);
  }
  return out;
}

function formatCurrentBlueprint(rawPreferences, themeMode) {
  const prefs = toPlainObject(rawPreferences);
  const hasBackup = Boolean(
    prefs.blueprintBackup &&
      typeof prefs.blueprintBackup === 'object' &&
      !Array.isArray(prefs.blueprintBackup),
  );
  return {
    activeBlueprintName:
      typeof prefs.activeBlueprintName === 'string' ? prefs.activeBlueprintName : null,
    blueprintAppliedAt:
      typeof prefs.blueprintAppliedAt === 'string' ? prefs.blueprintAppliedAt : null,
    hasBackup,
    navHiddenModules: sanitizeHiddenModules(prefs.navHiddenModules),
    navOrder: sanitizeNavOrder(prefs.navOrder),
    themeMode: THEME_MODES.includes(themeMode) ? themeMode : 'system',
  };
}

export function createBlueprintRouter({ pool, config, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
  router.use(requireAuth);

  router.get('/current', async (req, res) => {
    const { rows } = await pool.query('SELECT preferences, theme_mode FROM users WHERE id = $1', [
      req.user.id,
    ]);
    if (!rows[0]) {
      throw new AppError(404, 'User not found');
    }
    return res.json(formatCurrentBlueprint(rows[0].preferences, rows[0].theme_mode));
  });

  router.post('/apply', async (req, res) => {
    if (
      req.body &&
      typeof req.body === 'object' &&
      Object.prototype.hasOwnProperty.call(req.body, 'createStarterItems') &&
      req.body.createStarterItems !== undefined &&
      typeof req.body.createStarterItems !== 'boolean'
    ) {
      throw new AppError(400, 'Validation failed', {
        createStarterItems: 'Must be a boolean',
      });
    }

    const body = validate(lifeOsBlueprintV1Schema, req.body);
    const createStarterItems = req.body?.createStarterItems !== false;
    const today = todayInTz(new Date(), timeZone);
    const appliedAt = new Date().toISOString();

    const result = await withTransaction(pool, async (client) => {
      const userRes = await client.query(
        'SELECT preferences, theme_mode FROM users WHERE id = $1 FOR UPDATE',
        [req.user.id],
      );
      if (!userRes.rows[0]) {
        throw new AppError(404, 'User not found');
      }

      const rawPrefs = toPlainObject(userRes.rows[0].preferences);
      const currentThemeMode = THEME_MODES.includes(userRes.rows[0].theme_mode)
        ? userRes.rows[0].theme_mode
        : 'system';

      // Snapshot only top-level blueprint/nav/theme fields — never nest blueprintBackup inside itself.
      const backupSnapshot = {
        theme_mode: currentThemeMode,
        uiMode: rawPrefs.uiMode === 'default' || rawPrefs.uiMode === 'xr' ? rawPrefs.uiMode : null,
        navHiddenModules: sanitizeHiddenModules(rawPrefs.navHiddenModules),
        navOrder: sanitizeNavOrder(rawPrefs.navOrder),
        morningBriefTopics: Array.isArray(rawPrefs.morningBriefTopics)
          ? rawPrefs.morningBriefTopics.filter((t) => typeof t === 'string')
          : [],
        activeBlueprintName:
          typeof rawPrefs.activeBlueprintName === 'string' ? rawPrefs.activeBlueprintName : null,
        blueprintAppliedAt:
          typeof rawPrefs.blueprintAppliedAt === 'string' ? rawPrefs.blueprintAppliedAt : null,
      };

      const nextPrefs = {
        ...rawPrefs,
        blueprintBackup: backupSnapshot,
        activeBlueprintName: body.profileName,
        blueprintAppliedAt: appliedAt,
      };

      if (body.theme?.uiMode !== undefined) {
        nextPrefs.uiMode = body.theme.uiMode;
      }
      if (body.navigation?.hiddenModules !== undefined) {
        nextPrefs.navHiddenModules = sanitizeHiddenModules(body.navigation.hiddenModules);
      }
      if (body.navigation?.pinnedOrder !== undefined) {
        nextPrefs.navOrder = sanitizeNavOrder(body.navigation.pinnedOrder);
      }
      if (body.morningBrief?.topics !== undefined) {
        nextPrefs.morningBriefTopics = body.morningBrief.topics;
      }

      await client.query('UPDATE users SET preferences = $1::jsonb WHERE id = $2', [
        JSON.stringify(nextPrefs),
        req.user.id,
      ]);

      let createdTasks = 0;
      let createdHabits = 0;

      if (createStarterItems) {
        const starterTasks = Array.isArray(body.starterTasks)
          ? body.starterTasks.slice(0, 15)
          : [];
        if (starterTasks.length > 0) {
          const existingTasksRes = await client.query(
            `SELECT LOWER(title) AS title_key
             FROM tasks
             WHERE user_id = $1 AND task_date = $2::date`,
            [req.user.id, today],
          );
          const seenTaskTitles = new Set(existingTasksRes.rows.map((r) => r.title_key));

          for (const task of starterTasks) {
            const key = task.title.toLowerCase();
            if (seenTaskTitles.has(key)) continue;
            seenTaskTitles.add(key);

            const energyLevel = PRIORITY_TO_ENERGY[task.priority] || 'medium';
            const ins = await client.query(
              `INSERT INTO tasks (user_id, title, on_board, status, task_date, energy_level)
               VALUES ($1, $2, false, 'TODO', $3::date, $4)
               ON CONFLICT (id) DO NOTHING`,
              [req.user.id, task.title, today, energyLevel],
            );
            createdTasks += ins.rowCount || 0;
          }
        }

        const starterHabits = Array.isArray(body.starterHabits)
          ? body.starterHabits.slice(0, 12)
          : [];
        if (starterHabits.length > 0) {
          const existingHabitsRes = await client.query(
            `SELECT LOWER(title) AS title_key
             FROM habits
             WHERE user_id = $1`,
            [req.user.id],
          );
          const seenHabitTitles = new Set(existingHabitsRes.rows.map((r) => r.title_key));

          for (const habit of starterHabits) {
            const key = habit.title.toLowerCase();
            if (seenHabitTitles.has(key)) continue;
            seenHabitTitles.add(key);

            const targetPerWeek = CADENCE_TO_TARGET_PER_WEEK[habit.cadence] || 5;
            const ins = await client.query(
              `INSERT INTO habits (user_id, title, target_per_week, created_at)
               VALUES ($1, $2, $3, $4)`,
              [req.user.id, habit.title, targetPerWeek, new Date()],
            );
            createdHabits += ins.rowCount || 0;
          }
        }
      }

      return {
        applied: {
          activeBlueprintName: nextPrefs.activeBlueprintName,
          blueprintAppliedAt: appliedAt,
          uiMode: nextPrefs.uiMode ?? null,
          navHiddenModules: sanitizeHiddenModules(nextPrefs.navHiddenModules),
          navOrder: sanitizeNavOrder(nextPrefs.navOrder),
          morningBriefTopics: Array.isArray(nextPrefs.morningBriefTopics)
            ? nextPrefs.morningBriefTopics
            : [],
          hasBackup: true,
        },
        createdTasks,
        createdHabits,
      };
    });

    return res.json({
      ok: true,
      applied: result.applied,
      createdTasks: result.createdTasks,
      createdHabits: result.createdHabits,
    });
  });

  router.post('/undo', async (req, res) => {
    await withTransaction(pool, async (client) => {
      const userRes = await client.query(
        'SELECT preferences, theme_mode FROM users WHERE id = $1 FOR UPDATE',
        [req.user.id],
      );
      if (!userRes.rows[0]) {
        throw new AppError(404, 'User not found');
      }

      const rawPrefs = toPlainObject(userRes.rows[0].preferences);
      const backup = rawPrefs.blueprintBackup;
      if (!backup || typeof backup !== 'object' || Array.isArray(backup)) {
        throw new AppError(404, 'No blueprint backup found');
      }

      const nextPrefs = { ...rawPrefs };
      delete nextPrefs.blueprintBackup;

      if (backup.uiMode === 'default' || backup.uiMode === 'xr') {
        nextPrefs.uiMode = backup.uiMode;
      } else {
        delete nextPrefs.uiMode;
      }

      nextPrefs.navHiddenModules = sanitizeHiddenModules(backup.navHiddenModules);
      nextPrefs.navOrder = sanitizeNavOrder(backup.navOrder);
      nextPrefs.morningBriefTopics = Array.isArray(backup.morningBriefTopics)
        ? backup.morningBriefTopics.filter((t) => typeof t === 'string')
        : [];

      if (typeof backup.activeBlueprintName === 'string') {
        nextPrefs.activeBlueprintName = backup.activeBlueprintName;
      } else {
        delete nextPrefs.activeBlueprintName;
      }

      if (typeof backup.blueprintAppliedAt === 'string') {
        nextPrefs.blueprintAppliedAt = backup.blueprintAppliedAt;
      } else {
        delete nextPrefs.blueprintAppliedAt;
      }

      const nextThemeMode = THEME_MODES.includes(backup.theme_mode)
        ? backup.theme_mode
        : THEME_MODES.includes(userRes.rows[0].theme_mode)
          ? userRes.rows[0].theme_mode
          : 'system';

      await client.query(
        'UPDATE users SET preferences = $1::jsonb, theme_mode = $2 WHERE id = $3',
        [JSON.stringify(nextPrefs), nextThemeMode, req.user.id],
      );
    });

    return res.json({ ok: true, restored: true });
  });

  return router;
}
