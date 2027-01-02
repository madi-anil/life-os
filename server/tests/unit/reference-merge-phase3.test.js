import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { signSessionToken } from '../../src/services/crypto.js';

const TEST_USER = {
  id: '22222222-2222-4222-8222-222222222222',
  username: 'alice',
  name: 'Alice',
  role: 'user',
  is_active: true,
  locked_until: null,
  session_version: 1,
  theme_mode: 'light',
  preferences: {},
  feature_flags: {},
  last_login_at: null,
  created_at: new Date().toISOString(),
};

function createMockConfig(overrides = {}) {
  return {
    nodeEnv: 'test',
    isProd: false,
    isTest: true,
    port: 0,
    timeZone: 'Asia/Kolkata',
    adminPortalPath: '/moderator',
    logLevel: 'silent',
    databaseUrl: '',
    databaseUrlDirect: '',
    redisUrl: '',
    jwtSecret: 'test-jwt-secret-at-least-16-chars',
    passcodePepper: 'test-pepper-at-least-16-chars',
    turnstileSecretKey: '',
    cloudinaryCloudName: '',
    cloudinaryApiKey: '',
    cloudinaryApiSecret: '',
    geminiApiKey: '',
    appUrl: '',
    authRateLimitMax: 100,
    authRateLimitWindowMs: 60_000,
    apiRateLimitMax: 500,
    apiRateLimitWindowMs: 60_000,
    cookieName: 'life_os_session',
    cookieMaxAgeMs: 3600_000,
    maxBodyBytes: '100kb',
    lockoutThreshold: 5,
    lockoutDurationMs: 60_000,
    externalTimeoutMs: 5000,
    ...overrides,
  };
}

function createInMemoryCirclePool() {
  const settings = {
    max_members: 10,
    announcement: 'Welcome!',
    moderator_passcode_salt: null,
    moderator_passcode_hash: null,
    updated_at: new Date().toISOString(),
  };
  const members = new Map();
  const vaults = new Map();
  const sessions = new Map();
  const auditLogs = [];

  const runQuery = async (sql, params = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();
    if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK') return { rows: [], rowCount: 0 };
    if (q === 'SELECT 1 AS ok') return { rows: [{ ok: 1 }], rowCount: 1 };
    if (q.includes('FROM users WHERE id = $1')) {
      return params[0] === TEST_USER.id ? { rows: [TEST_USER], rowCount: 1 } : { rows: [], rowCount: 0 };
    }
    if (q.startsWith('SELECT max_members, announcement, moderator_passcode_hash FROM circle_settings')) {
      return { rows: [settings], rowCount: 1 };
    }
    if (q.startsWith('SELECT max_members, announcement, updated_at FROM circle_settings')) {
      return { rows: [settings], rowCount: 1 };
    }
    if (q.startsWith('SELECT max_members FROM circle_settings')) {
      return { rows: [{ max_members: settings.max_members }], rowCount: 1 };
    }
    if (q.startsWith('SELECT moderator_passcode_hash FROM circle_settings')) {
      return { rows: [{ moderator_passcode_hash: settings.moderator_passcode_hash }], rowCount: 1 };
    }
    if (q.startsWith('SELECT moderator_passcode_salt, moderator_passcode_hash FROM circle_settings')) {
      return { rows: [settings], rowCount: 1 };
    }
    if (q.startsWith('UPDATE circle_settings SET moderator_passcode_salt')) {
      settings.moderator_passcode_salt = params[0];
      settings.moderator_passcode_hash = params[1];
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('UPDATE circle_settings SET max_members')) {
      settings.max_members = params[0];
      settings.announcement = params[1];
      settings.updated_at = new Date().toISOString();
      return { rows: [settings], rowCount: 1 };
    }
    if (q.startsWith('SELECT COUNT(*)::int AS cnt FROM circle_members')) {
      return { rows: [{ cnt: members.size }], rowCount: 1 };
    }
    if (q.startsWith('SELECT username FROM circle_members WHERE username = $1')) {
      const m = members.get(params[0]);
      return { rows: m ? [{ username: m.username }] : [], rowCount: m ? 1 : 0 };
    }
    if (q.startsWith('INSERT INTO circle_members')) {
      members.set(params[0], {
        username: params[0],
        display_name: params[1],
        role: params[2],
        pin_salt: params[3],
        pin_hash: params[4],
        locked: false,
        created_at: new Date().toISOString(),
        last_active_at: new Date().toISOString(),
      });
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('INSERT INTO circle_vaults (username, public_state, encrypted_private) VALUES')) {
      vaults.set(params[0], { public_state: null, encrypted_private: null });
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('INSERT INTO circle_sessions')) {
      sessions.set(params[0], { actor: params[1], role: params[2], expires_at: params[3] });
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('SELECT actor, role, expires_at FROM circle_sessions')) {
      const s = sessions.get(params[0]);
      return { rows: s ? [s] : [], rowCount: s ? 1 : 0 };
    }
    if (q.startsWith('DELETE FROM circle_sessions WHERE token_hash')) {
      sessions.delete(params[0]);
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('DELETE FROM circle_sessions WHERE actor')) {
      for (const [k, v] of sessions.entries()) {
        if (v.actor === params[0]) sessions.delete(k);
      }
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('INSERT INTO circle_audit_logs')) {
      auditLogs.unshift({
        id: params[0],
        actor: params[1],
        role: params[2],
        action: params[3],
        target: params[4],
        createdAt: new Date().toISOString(),
      });
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('DELETE FROM circle_audit_logs')) {
      return { rows: [], rowCount: 0 };
    }
    if (q.startsWith('SELECT COUNT(*)::int AS total FROM circle_audit_logs')) {
      return { rows: [{ total: auditLogs.length }], rowCount: 1 };
    }
    if (q.startsWith('SELECT id, actor, role, action, target')) {
      return { rows: auditLogs.slice(params[1], params[1] + params[0]), rowCount: auditLogs.length };
    }
    if (q.startsWith('SELECT m.username, m.display_name, m.role, m.pin_salt')) {
      const m = members.get(params[0]);
      if (!m) return { rows: [], rowCount: 0 };
      const v = vaults.get(params[0]) || {};
      return { rows: [{ ...m, ...v }], rowCount: 1 };
    }
    if (q.startsWith('SELECT locked FROM circle_members WHERE username')) {
      const m = members.get(params[0]);
      return { rows: m ? [{ locked: m.locked }] : [], rowCount: m ? 1 : 0 };
    }
    if (q.startsWith('INSERT INTO circle_vaults (username, public_state, encrypted_private, updated_at)')) {
      const prev = vaults.get(params[0]) || { public_state: null, encrypted_private: null };
      vaults.set(params[0], {
        public_state: params[1] ? JSON.parse(params[1]) : prev.public_state,
        encrypted_private: params[2] ? JSON.parse(params[2]) : prev.encrypted_private,
      });
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('SELECT m.locked, v.public_state, v.encrypted_private')) {
      const m = members.get(params[0]);
      if (!m) return { rows: [], rowCount: 0 };
      const v = vaults.get(params[0]) || {};
      return { rows: [{ locked: m.locked, ...v }], rowCount: 1 };
    }
    if (q.startsWith('SELECT m.username, m.display_name AS "displayName"')) {
      const rows = [...members.values()].map((m) => {
        const v = vaults.get(m.username) || {};
        return {
          username: m.username,
          displayName: m.display_name,
          role: m.role,
          locked: m.locked,
          createdAt: m.created_at,
          lastActiveAt: m.last_active_at,
          taskCount: Array.isArray(v.public_state?.tasks) ? v.public_state.tasks.length : 0,
          privateEncrypted: Boolean(v.encrypted_private),
        };
      });
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('UPDATE circle_members SET locked')) {
      const m = members.get(params[0]);
      if (!m) return { rows: [], rowCount: 0 };
      m.locked = params[1];
      return { rows: [{ username: m.username }], rowCount: 1 };
    }
    if (q.startsWith('UPDATE circle_members SET last_active_at')) {
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('SELECT role, pin_salt, pin_hash FROM circle_members')) {
      const m = members.get(params[0]);
      return { rows: m ? [m] : [], rowCount: m ? 1 : 0 };
    }
    if (q.startsWith('DELETE FROM circle_members WHERE username')) {
      const existed = members.delete(params[0]);
      vaults.delete(params[0]);
      return { rows: [], rowCount: existed ? 1 : 0 };
    }
    if (q.startsWith('SELECT public_state FROM circle_vaults')) {
      const rows = [...vaults.values()].filter((v) => v.public_state?.prefs?.weeklyRecapOptIn === true);
      return { rows, rowCount: rows.length };
    }
    return { rows: [], rowCount: 0 };
  };

  return {
    query: runQuery,
    connect: async () => ({ query: runQuery, release: () => {} }),
  };
}

describe('Reference Merge Phase 3 backend routes', () => {
  beforeEach(() => {
    vi.stubEnv('ADMIN_PASSCODE', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('handles circle register, login, double-stripped vault, moderator isolation, and delete', async () => {
    const pool = createInMemoryCirclePool();
    const { app } = createApp({ pool, config: createMockConfig() });

    const status = await request(app).get('/api/circle/status');
    expect(status.status).toBe(200);
    expect(status.body.maxMembers).toBe(10);

    const reg = await request(app)
      .post('/api/circle/register')
      .send({ username: 'alice', displayName: 'Alice', pin: '4321' });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('owner');
    const token = reg.body.token;

    // Invalid AES envelope is rejected
    const badVault = await request(app)
      .put('/api/vault')
      .set('Authorization', `Bearer ${token}`)
      .send({ encryptedPrivate: { invalid: true } });
    expect(badVault.status).toBe(400);

    // Valid vault save strips private fields from publicState
    const okVault = await request(app)
      .put('/api/vault')
      .set('Authorization', `Bearer ${token}`)
      .send({
        publicState: {
          tasks: [{ id: 't1', completed: true }],
          diary: ['SHOULD_BE_STRIPPED'],
          prefs: { weeklyRecapOptIn: true },
        },
        encryptedPrivate: { v: 1, alg: 'AES-256-GCM', iv: 'abc', data: 'xyz' },
      });
    expect(okVault.status).toBe(200);

    const getVault = await request(app)
      .get('/api/vault')
      .set('Authorization', `Bearer ${token}`);
    expect(getVault.status).toBe(200);
    expect(getVault.body.publicState.diary).toBeUndefined();
    expect(getVault.body.encryptedPrivate.alg).toBe('AES-256-GCM');

    // Moderator one-time claim + second claim 409 + blocked from /api/vault
    const claim1 = await request(app).post('/api/moderator/claim').send({ passcode: 'modpass123' });
    expect(claim1.status).toBe(201);
    const modToken = claim1.body.token;

    const claim2 = await request(app).post('/api/moderator/claim').send({ passcode: 'modpass456' });
    expect(claim2.status).toBe(409);

    const modVaultBlocked = await request(app)
      .get('/api/vault')
      .set('Authorization', `Bearer ${modToken}`);
    expect(modVaultBlocked.status).toBe(401);

    const overview = await request(app)
      .get('/api/moderator/overview')
      .set('Authorization', `Bearer ${modToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.members[0].username).toBe('alice');
    expect(overview.body.members[0].privateEncrypted).toBe(true);

    const logs = await request(app)
      .get('/api/moderator/circle-audit-logs?limit=10&offset=0')
      .set('Authorization', `Bearer ${modToken}`);
    expect(logs.status).toBe(200);
    expect(logs.body.items.length).toBeGreaterThan(0);

    const del = await request(app)
      .post('/api/circle/delete-account')
      .set('Authorization', `Bearer ${token}`)
      .send({ pin: '4321' });
    expect(del.status).toBe(200);
  });

  it('enforces auth, English-only guard, and 503 missing GEMINI_API_KEY on /api/ai/*', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const pool = createInMemoryCirclePool();
    const config = createMockConfig({ geminiApiKey: '' });
    const { app } = createApp({ pool, config });
    const sessionCookie = `${config.cookieName}=${signSessionToken(TEST_USER, config)}`;

    const unauthRes = await request(app)
      .post('/api/ai/morning-brief')
      .send({ language: 'te' });
    expect(unauthRes.status).toBe(401);

    const teRes = await request(app)
      .post('/api/ai/morning-brief')
      .set('Cookie', sessionCookie)
      .send({ language: 'te' });
    expect(teRes.status).toBe(400);

    const noKeyRes = await request(app)
      .post('/api/ai/morning-brief')
      .set('Cookie', sessionCookie)
      .send({ language: 'en' });
    expect(noKeyRes.status).toBe(503);
  });
});
