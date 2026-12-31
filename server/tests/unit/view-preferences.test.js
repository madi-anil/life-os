import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import {
  BACKGROUND_STYLES,
  DENSITY_MODES,
  DEFAULT_USER_PREFERENCES,
  DEFAULT_VIEW_PREFERENCES,
  MOTION_LEVELS,
  SURFACE_STYLES,
  TODAY_CARDS,
  normalizeTodayCardOrder,
  normalizeUserPreferences,
  normalizeViewPreferences,
  userPreferencesUpdateSchema,
} from '@life-os/shared';
import { AppError, createErrorHandler } from '../../src/middleware/errors.js';
import { createMeRouter } from '../../src/routes/me.js';

function createMockMePool(initialUsers) {
  const users = new Map(
    Object.entries(initialUsers).map(([id, row]) => [id, structuredClone(row)]),
  );
  const txEvents = [];

  async function runQuery(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK') {
      txEvents.push(q);
      return { rows: [], rowCount: 0 };
    }

    if (q === 'SELECT preferences FROM users WHERE id = $1 FOR UPDATE') {
      const user = users.get(params[0]);
      return {
        rows: user ? [{ preferences: structuredClone(user.preferences) }] : [],
        rowCount: user ? 1 : 0,
      };
    }

    if (q === 'UPDATE users SET preferences = $1::jsonb WHERE id = $2 RETURNING preferences') {
      const user = users.get(params[1]);
      if (!user) return { rows: [], rowCount: 0 };
      user.preferences = JSON.parse(params[0]);
      return {
        rows: [{ preferences: structuredClone(user.preferences) }],
        rowCount: 1,
      };
    }

    throw new Error(`Unexpected me router query: ${q}`);
  }

  const client = {
    query: runQuery,
    release: vi.fn(),
  };

  const pool = {
    query: runQuery,
    connect: vi.fn(async () => client),
  };

  return { pool, client, users, txEvents };
}

function buildMeApp(pool) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/me',
    createMeRouter({
      pool,
      config: { timeZone: 'Asia/Kolkata' },
      requireAuth: (req, _res, next) => {
        const userId = req.headers['x-test-user'];
        if (!userId) {
          throw new AppError(401, 'Not logged in');
        }
        req.user = { id: String(userId) };
        next();
      },
    }),
  );
  app.use(createErrorHandler());
  return app;
}

describe('View preferences schemas & normalizers', () => {
  it('exposes expected DEFAULT_VIEW_PREFERENCES and normalizes empty/invalid inputs', () => {
    expect(DEFAULT_VIEW_PREFERENCES).toEqual({
      backgroundStyle: 'fluid_water_mood',
      surfaceStyle: 'glassy',
      motionLevel: 'subtle',
      density: 'comfortable',
      todayCardOrder: TODAY_CARDS,
      todayHiddenCards: [],
    });
    expect(DEFAULT_VIEW_PREFERENCES.todayCardOrder).toHaveLength(11);
    expect(normalizeViewPreferences()).toEqual(DEFAULT_VIEW_PREFERENCES);
    expect(normalizeViewPreferences({})).toEqual(DEFAULT_VIEW_PREFERENCES);
    expect(
      normalizeViewPreferences({
        backgroundStyle: 'invalid',
        surfaceStyle: 'invalid',
        motionLevel: 'invalid',
        density: 'invalid',
        todayHiddenCards: ['Mood', 'NotACard', 'Mood', 42],
        minimalSolidPrior: {
          backgroundStyle: 'flexible_dark_glass',
          surfaceStyle: 'crisp_solid',
          motionLevel: 'off',
          density: 'compact',
        },
      }),
    ).toEqual({
      ...DEFAULT_VIEW_PREFERENCES,
      todayHiddenCards: ['Mood'],
      minimalSolidPrior: {
        backgroundStyle: 'flexible_dark_glass',
        surfaceStyle: 'crisp_solid',
        motionLevel: 'off',
        density: 'compact',
      },
    });
  });

  it('validates enum values in userPreferencesUpdateSchema and rejects empty or invalid payloads', () => {
    for (const backgroundStyle of BACKGROUND_STYLES) {
      expect(userPreferencesUpdateSchema.safeParse({ backgroundStyle }).success).toBe(true);
    }
    for (const surfaceStyle of SURFACE_STYLES) {
      expect(userPreferencesUpdateSchema.safeParse({ surfaceStyle }).success).toBe(true);
    }
    for (const motionLevel of MOTION_LEVELS) {
      expect(userPreferencesUpdateSchema.safeParse({ motionLevel }).success).toBe(true);
    }
    for (const density of DENSITY_MODES) {
      expect(userPreferencesUpdateSchema.safeParse({ density }).success).toBe(true);
    }
    expect(
      userPreferencesUpdateSchema.safeParse({ todayHiddenCards: ['Mood', 'Vision'] }).success,
    ).toBe(true);
    expect(
      userPreferencesUpdateSchema.safeParse({
        minimalSolidPrior: { backgroundStyle: 'fluid_water_mood', motionLevel: 'vivid' },
      }).success,
    ).toBe(true);
    expect(userPreferencesUpdateSchema.safeParse({ minimalSolidPrior: null }).success).toBe(true);

    // Reject empty object
    expect(userPreferencesUpdateSchema.safeParse({}).success).toBe(false);

    // Reject invalid enums & unknown hidden cards
    const invalidPayloads = [
      { backgroundStyle: 'neon_grid' },
      { surfaceStyle: 'matte_paper' },
      { motionLevel: 'extreme' },
      { density: 'cozy' },
      { todayHiddenCards: ['NonExistentCard'] },
      { minimalSolidPrior: { backgroundStyle: 'bad_bg' } },
    ];
    for (const payload of invalidPayloads) {
      expect(userPreferencesUpdateSchema.safeParse(payload).success).toBe(false);
    }
  });

  it('keeps DEFAULT_USER_PREFERENCES and normalizeUserPreferences({}) backwards-compatible', () => {
    expect(DEFAULT_USER_PREFERENCES).toEqual({
      waterReminder: {
        enabled: false,
        targetGlasses: 8,
        startTime: '09:00',
        endTime: '21:00',
        intervalMin: 90,
      },
      bathReminder: {
        enabled: false,
        time: '08:00',
      },
    });
    expect(normalizeUserPreferences({})).toEqual(DEFAULT_USER_PREFERENCES);
    expect(normalizeUserPreferences(null)).toEqual(DEFAULT_USER_PREFERENCES);
  });
});

describe('normalizeTodayCardOrder()', () => {
  it('returns all 11 default cards for undefined, null, or []', () => {
    expect(normalizeTodayCardOrder(undefined)).toEqual(TODAY_CARDS);
    expect(normalizeTodayCardOrder(null)).toEqual(TODAY_CARDS);
    expect(normalizeTodayCardOrder([])).toEqual(TODAY_CARDS);
    expect(normalizeTodayCardOrder([])).toHaveLength(11);
  });

  it('preserves custom order, deduplicates, drops unknown keys, and appends missing cards', () => {
    const customFull = [...TODAY_CARDS].reverse();
    expect(normalizeTodayCardOrder(customFull)).toEqual(customFull);

    const messy = ['Vision', 'Mood', 'Vision', 'UnknownWidget', 'Tasks', 'Mood', 123];
    const result = normalizeTodayCardOrder(messy);
    expect(result).toHaveLength(11);
    expect(result.slice(0, 3)).toEqual(['Vision', 'Mood', 'Tasks']);
    expect(result.slice(3)).toEqual(
      TODAY_CARDS.filter((card) => card !== 'Vision' && card !== 'Mood' && card !== 'Tasks'),
    );
  });
});

describe('PATCH /api/me/preferences partial-update merge preservation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function makeInitialPrefs() {
    return {
      waterReminder: {
        enabled: true,
        targetGlasses: 10,
        startTime: '08:00',
        endTime: '20:00',
        intervalMin: 60,
      },
      bathReminder: {
        enabled: true,
        time: '07:30',
      },
      seasonalEffectsEnabled: true,
      xrUiEnabled: true,
      reminderPrefs: { enabled: true, quietStart: '22:00', quietEnd: '07:00' },
      notifPermission: 'granted',
      a2hsDismissed: true,
      installState: 'installed',
      navHiddenModules: ['icks'],
      vibeCompanion: {
        enabled: true,
        personality: 'gentle',
        frequency: 'balanced',
        quietStart: '22:00',
        quietEnd: '07:00',
        absenceAlertsEnabled: true,
        customLines: ['Keep breathing'],
      },
      diary: {
        themePreset: 'warm_paper',
        fontPreset: 'serif',
      },
    };
  }

  it('preserves all existing preference keys across view preference partial updates', async () => {
    const initialPrefs = makeInitialPrefs();
    const db = createMockMePool({
      'user-1': { preferences: initialPrefs },
    });
    const app = buildMeApp(db.pool);

    const res1 = await request(app)
      .patch('/api/me/preferences')
      .set('x-test-user', 'user-1')
      .send({
        backgroundStyle: 'minimal_solid',
        surfaceStyle: 'crisp_solid',
        motionLevel: 'off',
        density: 'compact',
        todayCardOrder: ['Tasks', 'Habits'],
        todayHiddenCards: ['Ick List', 'Vision'],
        minimalSolidPrior: {
          backgroundStyle: 'fluid_water_mood',
          surfaceStyle: 'glassy',
          motionLevel: 'vivid',
          density: 'comfortable',
        },
      });

    expect(res1.status).toBe(200);
    expect(db.client.release).toHaveBeenCalledTimes(1);

    const expectedCardOrder = [
      'Tasks',
      'Habits',
      ...TODAY_CARDS.filter((c) => c !== 'Tasks' && c !== 'Habits'),
    ];
    expect(res1.body.preferences).toMatchObject({
      waterReminder: initialPrefs.waterReminder,
      bathReminder: initialPrefs.bathReminder,
      diary: initialPrefs.diary,
      navHiddenModules: initialPrefs.navHiddenModules,
      vibeCompanion: initialPrefs.vibeCompanion,
      backgroundStyle: 'minimal_solid',
      surfaceStyle: 'crisp_solid',
      motionLevel: 'off',
      density: 'compact',
      todayCardOrder: expectedCardOrder,
      todayHiddenCards: ['Ick List', 'Vision'],
      minimalSolidPrior: {
        backgroundStyle: 'fluid_water_mood',
        surfaceStyle: 'glassy',
        motionLevel: 'vivid',
        density: 'comfortable',
      },
    });

    // Verify all unrelated keys persisted in the DB jsonb row
    const persisted = db.users.get('user-1').preferences;
    expect(persisted.waterReminder).toEqual(initialPrefs.waterReminder);
    expect(persisted.bathReminder).toEqual(initialPrefs.bathReminder);
    expect(persisted.seasonalEffectsEnabled).toBe(true);
    expect(persisted.xrUiEnabled).toBe(true);
    expect(persisted.reminderPrefs).toEqual(initialPrefs.reminderPrefs);
    expect(persisted.notifPermission).toBe('granted');
    expect(persisted.a2hsDismissed).toBe(true);
    expect(persisted.installState).toBe('installed');
    expect(persisted.navHiddenModules).toEqual(initialPrefs.navHiddenModules);
    expect(persisted.vibeCompanion).toEqual(initialPrefs.vibeCompanion);
    expect(persisted.diary).toEqual(initialPrefs.diary);

    // Partial update of a single view field keeps previous view fields + all existing keys
    const res2 = await request(app)
      .patch('/api/me/preferences')
      .set('x-test-user', 'user-1')
      .send({ density: 'comfortable' });

    expect(res2.status).toBe(200);
    expect(res2.body.preferences.density).toBe('comfortable');
    expect(res2.body.preferences.backgroundStyle).toBe('minimal_solid');
    expect(res2.body.preferences.surfaceStyle).toBe('crisp_solid');
    expect(res2.body.preferences.motionLevel).toBe('off');
    expect(res2.body.preferences.todayCardOrder).toEqual(expectedCardOrder);
    expect(res2.body.preferences.todayHiddenCards).toEqual(['Ick List', 'Vision']);
    expect(res2.body.preferences.minimalSolidPrior).toEqual({
      backgroundStyle: 'fluid_water_mood',
      surfaceStyle: 'glassy',
      motionLevel: 'vivid',
      density: 'comfortable',
    });
    expect(db.users.get('user-1').preferences.seasonalEffectsEnabled).toBe(true);
    expect(db.users.get('user-1').preferences.installState).toBe('installed');
  });

  it('removes minimalSolidPrior when sent as null while keeping all other keys intact', async () => {
    const initialPrefs = {
      ...makeInitialPrefs(),
      backgroundStyle: 'minimal_solid',
      surfaceStyle: 'crisp_solid',
      minimalSolidPrior: {
        backgroundStyle: 'flexible_dark_glass',
        surfaceStyle: 'glassy',
        motionLevel: 'subtle',
        density: 'comfortable',
      },
    };
    const db = createMockMePool({
      'user-1': { preferences: initialPrefs },
    });
    const app = buildMeApp(db.pool);

    const res = await request(app).patch('/api/me/preferences').set('x-test-user', 'user-1').send({
      backgroundStyle: 'flexible_dark_glass',
      minimalSolidPrior: null,
    });

    expect(res.status).toBe(200);
    expect(res.body.preferences.backgroundStyle).toBe('flexible_dark_glass');
    expect(res.body.preferences.surfaceStyle).toBe('crisp_solid');
    expect(res.body.preferences.minimalSolidPrior).toBeUndefined();

    const persisted = db.users.get('user-1').preferences;
    expect(Object.prototype.hasOwnProperty.call(persisted, 'minimalSolidPrior')).toBe(false);
    expect(persisted.waterReminder).toEqual(initialPrefs.waterReminder);
    expect(persisted.bathReminder).toEqual(initialPrefs.bathReminder);
    expect(persisted.seasonalEffectsEnabled).toBe(true);
    expect(persisted.xrUiEnabled).toBe(true);
    expect(persisted.reminderPrefs).toEqual(initialPrefs.reminderPrefs);
    expect(persisted.notifPermission).toBe('granted');
    expect(persisted.a2hsDismissed).toBe(true);
    expect(persisted.installState).toBe('installed');
    expect(persisted.navHiddenModules).toEqual(initialPrefs.navHiddenModules);
    expect(persisted.vibeCompanion).toEqual(initialPrefs.vibeCompanion);
    expect(persisted.diary).toEqual(initialPrefs.diary);
  });

  it('returns 400 on invalid view preference enums without mutating stored preferences', async () => {
    const initialPrefs = makeInitialPrefs();
    const db = createMockMePool({
      'user-1': { preferences: initialPrefs },
    });
    const app = buildMeApp(db.pool);

    const invalidRequests = [
      { backgroundStyle: 'invalid_bg' },
      { surfaceStyle: 'invalid_surface' },
      { motionLevel: 'invalid_motion' },
      { density: 'invalid_density' },
      { todayHiddenCards: ['InvalidCard'] },
    ];

    for (const payload of invalidRequests) {
      const res = await request(app)
        .patch('/api/me/preferences')
        .set('x-test-user', 'user-1')
        .send(payload);
      expect(res.status).toBe(400);
    }

    expect(db.users.get('user-1').preferences).toEqual(initialPrefs);
  });
});
