import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import {
  BLUEPRINT_SCHEMA_VERSION,
  OFFLINE_DB_NAME,
  OFFLINE_STORES,
  WARDROBE_MEDIA_DB_NAME,
  buildExternalAiBlueprintPrompt,
  buildMutationEnvelope,
  extractBlueprintJson,
  isRetryableOfflineError,
  lifeOsBlueprintV1Schema,
} from '@life-os/shared';
import { AppError, createErrorHandler } from '../../src/middleware/errors.js';
import { createBlueprintRouter } from '../../src/routes/blueprint.js';

function makeValidBlueprint(overrides = {}) {
  return {
    schemaVersion: BLUEPRINT_SCHEMA_VERSION,
    profileName: 'Alex Rivera',
    theme: {
      uiMode: 'xr',
      accentColor: '#E2A857',
    },
    navigation: {
      hiddenModules: ['icks'],
      pinnedOrder: ['tasks', 'tracker', 'wardrobe'],
    },
    vision: {
      anchorQuote: 'Steady steps every day.',
      boardTitle: '2027 Horizon',
      areas: [
        { name: 'Health', notes: ['Move regularly', 'Sleep well'] },
        { name: 'Craft', notes: ['Ship calm software'] },
      ],
    },
    morningBrief: {
      topics: ['Energy', 'Focus'],
    },
    starterTasks: [
      { title: 'Plan the week in 10 minutes', priority: 'medium', area: 'Craft' },
    ],
    starterHabits: [
      { title: '15-minute walk', cadence: 'daily' },
      { title: 'Weekly review', cadence: 'weekly' },
    ],
    ...overrides,
  };
}

function createMockBlueprintPool(initialUsers) {
  const users = new Map(
    Object.entries(initialUsers).map(([id, row]) => [id, structuredClone(row)]),
  );
  const tasks = [];
  const habits = [];
  const txEvents = [];

  async function runQuery(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK') {
      txEvents.push(q);
      return { rows: [], rowCount: 0 };
    }

    if (q.startsWith('SELECT preferences, theme_mode FROM users WHERE id = $1')) {
      const user = users.get(params[0]);
      return { rows: user ? [structuredClone(user)] : [], rowCount: user ? 1 : 0 };
    }

    if (q === 'UPDATE users SET preferences = $1::jsonb WHERE id = $2') {
      const user = users.get(params[1]);
      if (!user) return { rows: [], rowCount: 0 };
      user.preferences = JSON.parse(params[0]);
      return { rows: [], rowCount: 1 };
    }

    if (q === 'UPDATE users SET preferences = $1::jsonb, theme_mode = $2 WHERE id = $3') {
      const user = users.get(params[2]);
      if (!user) return { rows: [], rowCount: 0 };
      user.preferences = JSON.parse(params[0]);
      user.theme_mode = params[1];
      return { rows: [], rowCount: 1 };
    }

    if (q.includes('FROM tasks WHERE user_id = $1 AND task_date = $2::date')) {
      const rows = tasks
        .filter((t) => t.user_id === params[0] && t.task_date === params[1])
        .map((t) => ({ title_key: t.title.toLowerCase() }));
      return { rows, rowCount: rows.length };
    }

    if (q.startsWith('INSERT INTO tasks')) {
      tasks.push({
        user_id: params[0],
        title: params[1],
        task_date: params[2],
        energy_level: params[3],
      });
      return { rows: [], rowCount: 1 };
    }

    if (q.includes('FROM habits WHERE user_id = $1')) {
      const rows = habits
        .filter((h) => h.user_id === params[0])
        .map((h) => ({ title_key: h.title.toLowerCase() }));
      return { rows, rowCount: rows.length };
    }

    if (q.startsWith('INSERT INTO habits')) {
      habits.push({
        user_id: params[0],
        title: params[1],
        target_per_week: params[2],
      });
      return { rows: [], rowCount: 1 };
    }

    throw new Error(`Unexpected blueprint query: ${q}`);
  }

  const client = {
    query: runQuery,
    release: vi.fn(),
  };

  const pool = {
    query: runQuery,
    connect: vi.fn(async () => client),
  };

  return { pool, client, users, tasks, habits, txEvents };
}

function buildBlueprintApp(pool) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/blueprint',
    createBlueprintRouter({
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

describe('Stage 3 — Blueprint schema, parser, prompt & offline contract', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lifeOsBlueprintV1Schema accepts a valid blueprint and deduplicates nav arrays', () => {
    const bp = makeValidBlueprint({
      navigation: {
        hiddenModules: ['icks', 'icks', 'circle'],
        pinnedOrder: ['tasks', 'tasks', 'wardrobe'],
      },
    });
    const parsed = lifeOsBlueprintV1Schema.safeParse(bp);
    expect(parsed.success).toBe(true);
    expect(parsed.data.schemaVersion).toBe('life-os-blueprint-v1');
    expect(parsed.data.navigation.hiddenModules).toEqual(['icks', 'circle']);
    expect(parsed.data.navigation.pinnedOrder).toEqual(['tasks', 'wardrobe']);
  });

  it('lifeOsBlueprintV1Schema rejects wrong schemaVersion, hiding today/settings, and script/javascript injections', () => {
    expect(
      lifeOsBlueprintV1Schema.safeParse(makeValidBlueprint({ schemaVersion: 'v2-wrong' })).success,
    ).toBe(false);

    expect(
      lifeOsBlueprintV1Schema.safeParse(
        makeValidBlueprint({ navigation: { hiddenModules: ['today'] } }),
      ).success,
    ).toBe(false);

    expect(
      lifeOsBlueprintV1Schema.safeParse(
        makeValidBlueprint({ navigation: { hiddenModules: ['settings'] } }),
      ).success,
    ).toBe(false);

    expect(
      lifeOsBlueprintV1Schema.safeParse(
        makeValidBlueprint({ navigation: { hiddenModules: ['tasks', 'today', 'settings'] } }),
      ).success,
    ).toBe(false);

    expect(
      lifeOsBlueprintV1Schema.safeParse(
        makeValidBlueprint({ profileName: '<script>alert(1)</script>' }),
      ).success,
    ).toBe(false);

    expect(
      lifeOsBlueprintV1Schema.safeParse(
        makeValidBlueprint({
          vision: {
            anchorQuote: 'javascript:alert(1)',
            areas: [{ name: 'Health' }],
          },
        }),
      ).success,
    ).toBe(false);

    expect(
      lifeOsBlueprintV1Schema.safeParse(
        makeValidBlueprint({
          starterTasks: [{ title: 'Click javascript:void(0)', priority: 'low' }],
        }),
      ).success,
    ).toBe(false);
  });

  it('extractBlueprintJson parses raw JSON and fenced prose and strips dangerous keys', () => {
    const raw =
      '{"schemaVersion":"life-os-blueprint-v1","profileName":"Sam","__proto__":{"polluted":true},"constructor":{"bad":1},"prototype":{"evil":true},"nested":{"__proto__":{"x":1},"ok":"yes"}}';
    const parsedRaw = extractBlueprintJson(raw);
    expect(parsedRaw.profileName).toBe('Sam');
    expect(Object.prototype.hasOwnProperty.call(parsedRaw, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsedRaw, 'constructor')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsedRaw, 'prototype')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsedRaw.nested, '__proto__')).toBe(false);
    expect(parsedRaw.nested.ok).toBe('yes');
    expect({}.polluted).toBeUndefined();

    const fenced = [
      'Here is your personalized workspace setup based on our chat:',
      '',
      '```json',
      '{"schemaVersion":"life-os-blueprint-v1","profileName":"Maya","__proto__":{"hacked":true},"theme":{"uiMode":"default","accentColor":"#123456"}}',
      '```',
      '',
      'Paste this into Blueprint Studio whenever you are ready.',
    ].join('\n');
    const parsedFenced = extractBlueprintJson(fenced);
    expect(parsedFenced).toEqual({
      schemaVersion: 'life-os-blueprint-v1',
      profileName: 'Maya',
      theme: { uiMode: 'default', accentColor: '#123456' },
    });
    expect({}.hacked).toBeUndefined();

    expect(() => extractBlueprintJson('')).toThrow();
    expect(() => extractBlueprintJson('not json at all')).toThrow();
  });

  it('buildExternalAiBlueprintPrompt includes schema version and 1-question-at-a-time instruction', () => {
    const prompt = buildExternalAiBlueprintPrompt({
      profileName: 'Jordan',
      theme: { uiMode: 'xr', accentColor: '#4A90E2' },
      hiddenModules: ['icks', 'today'],
      pinnedOrder: ['wardrobe', 'tasks'],
    });
    expect(prompt).toContain('life-os-blueprint-v1');
    expect(prompt).toMatch(/ONE short question at a time/i);
    expect(prompt).toContain('today');
    expect(prompt).toContain('settings');
    expect(prompt).toContain('Jordan');
  });

  it('offlineContract exports exact store names and retryable status classification', () => {
    expect(OFFLINE_DB_NAME).toBe('life_os_offline_v1');
    expect(WARDROBE_MEDIA_DB_NAME).toBe('life_os_wardrobe_media_v1');
    expect(OFFLINE_STORES).toEqual({
      API_CACHE: 'api_cache',
      MUTATION_OUTBOX: 'mutation_outbox',
      SYNC_META: 'sync_meta',
      OKF_CACHE: 'okf_cache',
    });

    expect(isRetryableOfflineError(undefined)).toBe(true);
    expect(isRetryableOfflineError(null)).toBe(true);
    expect(isRetryableOfflineError(0)).toBe(true);
    expect(isRetryableOfflineError(408)).toBe(true);
    expect(isRetryableOfflineError(425)).toBe(true);
    expect(isRetryableOfflineError(429)).toBe(true);
    expect(isRetryableOfflineError(500)).toBe(true);
    expect(isRetryableOfflineError(503)).toBe(true);

    expect(isRetryableOfflineError(400)).toBe(false);
    expect(isRetryableOfflineError(401)).toBe(false);
    expect(isRetryableOfflineError(403)).toBe(false);
    expect(isRetryableOfflineError(404)).toBe(false);
    expect(isRetryableOfflineError(422)).toBe(false);

    const env = buildMutationEnvelope({ method: 'post', path: '/api/tasks', body: { title: 'Hi' } });
    expect(env.method).toBe('POST');
    expect(env.path).toBe('/api/tasks');
    expect(env.status).toBe('pending');
    expect(env.attempts).toBe(0);
    expect(env.clientMutationId).toBeTruthy();
    expect(() => buildMutationEnvelope({ method: 'GET', path: '/api/tasks' })).toThrow(TypeError);
    expect(() => buildMutationEnvelope({ method: 'POST', path: 'http://evil.test' })).toThrow(
      TypeError,
    );
  });

  it('/api/blueprint handles 401, apply with backup, protected module rejection, 404 undo, and restore', async () => {
    const db = createMockBlueprintPool({
      'user-a': {
        theme_mode: 'dark',
        preferences: {
          uiMode: 'default',
          navHiddenModules: ['money'],
          navOrder: ['diary', 'tasks'],
          morningBriefTopics: ['Sleep'],
          activeBlueprintName: 'Original Setup',
          blueprintAppliedAt: '2026-12-01T00:00:00.000Z',
        },
      },
      'user-b': {
        theme_mode: 'light',
        preferences: {},
      },
    });
    const app = buildBlueprintApp(db.pool);

    // 401 unauthenticated across routes
    expect((await request(app).get('/api/blueprint/current')).status).toBe(401);
    expect((await request(app).post('/api/blueprint/apply').send(makeValidBlueprint())).status).toBe(
      401,
    );
    expect((await request(app).post('/api/blueprint/undo')).status).toBe(401);

    // Reject hiding today or settings
    const hideToday = await request(app)
      .post('/api/blueprint/apply')
      .set('x-test-user', 'user-a')
      .send(makeValidBlueprint({ navigation: { hiddenModules: ['today'] } }));
    expect(hideToday.status).toBe(400);

    const hideSettings = await request(app)
      .post('/api/blueprint/apply')
      .set('x-test-user', 'user-a')
      .send(makeValidBlueprint({ navigation: { hiddenModules: ['settings'] } }));
    expect(hideSettings.status).toBe(400);

    // 404 undo when no backup exists
    const noBackupUndo = await request(app)
      .post('/api/blueprint/undo')
      .set('x-test-user', 'user-b');
    expect(noBackupUndo.status).toBe(404);

    // Apply saves non-nested backup and updates preferences + starter items
    const applyRes = await request(app)
      .post('/api/blueprint/apply')
      .set('x-test-user', 'user-a')
      .send(makeValidBlueprint());
    expect(applyRes.status).toBe(200);
    expect(applyRes.body.ok).toBe(true);
    expect(applyRes.body.applied.activeBlueprintName).toBe('Alex Rivera');
    expect(applyRes.body.applied.uiMode).toBe('xr');
    expect(applyRes.body.applied.navHiddenModules).toEqual(['icks']);
    expect(applyRes.body.applied.navHiddenModules).not.toContain('today');
    expect(applyRes.body.applied.navHiddenModules).not.toContain('settings');
    expect(applyRes.body.applied.hasBackup).toBe(true);
    expect(applyRes.body.createdTasks).toBe(1);
    expect(applyRes.body.createdHabits).toBe(2);

    const savedPrefs = db.users.get('user-a').preferences;
    expect(savedPrefs.blueprintBackup).toEqual({
      theme_mode: 'dark',
      uiMode: 'default',
      navHiddenModules: ['money'],
      navOrder: ['diary', 'tasks'],
      morningBriefTopics: ['Sleep'],
      activeBlueprintName: 'Original Setup',
      blueprintAppliedAt: '2026-12-01T00:00:00.000Z',
    });
    expect(savedPrefs.blueprintBackup.blueprintBackup).toBeUndefined();
    expect(db.client.release).toHaveBeenCalled();

    // Undo restores previous preferences & removes backup
    const undoRes = await request(app)
      .post('/api/blueprint/undo')
      .set('x-test-user', 'user-a');
    expect(undoRes.status).toBe(200);
    expect(undoRes.body).toEqual({ ok: true, restored: true });

    const restoredUser = db.users.get('user-a');
    expect(restoredUser.theme_mode).toBe('dark');
    expect(restoredUser.preferences.uiMode).toBe('default');
    expect(restoredUser.preferences.navHiddenModules).toEqual(['money']);
    expect(restoredUser.preferences.navOrder).toEqual(['diary', 'tasks']);
    expect(restoredUser.preferences.morningBriefTopics).toEqual(['Sleep']);
    expect(restoredUser.preferences.activeBlueprintName).toBe('Original Setup');
    expect(restoredUser.preferences.blueprintBackup).toBeUndefined();

    // Second undo returns 404 because backup was cleared
    const secondUndo = await request(app)
      .post('/api/blueprint/undo')
      .set('x-test-user', 'user-a');
    expect(secondUndo.status).toBe(404);
  });
});
