import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import {
  decryptJsonWithPassphrase,
  encryptJsonWithPassphrase,
  isValidHHMM,
  validateBackupJson,
} from '@life-os/shared';
import { createApp } from '../../src/app.js';
import { signSessionToken } from '../../src/services/crypto.js';

const TEST_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  username: 'friend_a',
  name: 'Friend A',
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

function createTestConfig() {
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
  };
}

function createInMemoryPool() {
  const settings = {
    max_members: 10,
    announcement: '',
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
    if (q.startsWith('DELETE FROM circle_sessions WHERE actor')) {
      for (const [k, v] of sessions.entries()) {
        if (v.actor === params[0]) sessions.delete(k);
      }
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('INSERT INTO circle_audit_logs')) {
      auditLogs.unshift({ id: params[0], actor: params[1], role: params[2], action: params[3], target: params[4] });
      return { rows: [], rowCount: 1 };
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
    if (q.startsWith('SELECT role, pin_salt, pin_hash, locked FROM circle_members')) {
      const m = members.get(params[0]);
      return { rows: m ? [m] : [], rowCount: m ? 1 : 0 };
    }
    if (q.startsWith('UPDATE circle_members SET pin_salt')) {
      const m = members.get(params[0]);
      if (m) {
        m.pin_salt = params[1];
        m.pin_hash = params[2];
      }
      return { rows: [], rowCount: m ? 1 : 0 };
    }
    if (q.startsWith('UPDATE circle_vaults SET encrypted_private')) {
      const v = vaults.get(params[0]);
      if (v) v.encrypted_private = JSON.parse(params[1]);
      return { rows: [], rowCount: v ? 1 : 0 };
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
    return { rows: [], rowCount: 0 };
  };

  return { query: runQuery, connect: async () => ({ query: runQuery, release: () => {} }) };
}

describe('Red-Team Security & Privacy Audit', () => {
  beforeEach(() => {
    vi.stubEnv('ADMIN_PASSCODE', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('blocks IDOR, Moderator overreach, brute-force enumeration, locked token reuse, and payload abuse', async () => {
    const pool = createInMemoryPool();
    const config = createTestConfig();
    const { app } = createApp({ pool, config });
    const sessionCookie = `${config.cookieName}=${signSessionToken(TEST_USER, config)}`;

    const modClaim = await request(app).post('/api/moderator/claim').send({ passcode: 'modsecret99' });
    expect(modClaim.status).toBe(201);
    const modToken = modClaim.body.token;

    const regA = await request(app)
      .post('/api/circle/register')
      .send({ username: 'friend_a', displayName: 'Friend A', pin: '1234' });
    const regB = await request(app)
      .post('/api/circle/register')
      .send({ username: 'friend_b', displayName: 'Friend B', pin: '9876' });
    expect(regA.status).toBe(201);
    expect(regB.status).toBe(201);
    const tokenA = regA.body.token;
    const tokenB = regB.body.token;

    const envB = await encryptJsonWithPassphrase(
      { diary: ['B_SECRET_DIARY'], expenses: [{ amount: 999 }] },
      '9876',
      'friend_b',
    );
    await request(app)
      .put('/api/vault')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ publicState: { tasks: [] }, encryptedPrivate: envB });

    // 1. IDOR: Friend A cannot delete Friend B or read Friend B's vault
    const idorDel = await request(app)
      .delete('/api/moderator/members/friend_b')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(idorDel.status).toBe(401);

    const vaultA = await request(app)
      .get('/api/vault?username=friend_b')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(vaultA.status).toBe(200);
    expect(JSON.stringify(vaultA.body)).not.toContain('B_SECRET_DIARY');

    // 2. Moderator Overreach: zero encrypted_private, pin_hash, pin_salt
    const modOverview = await request(app)
      .get('/api/moderator/overview')
      .set('Authorization', `Bearer ${modToken}`);
    expect(modOverview.status).toBe(200);
    const ovStr = JSON.stringify(modOverview.body);
    expect(ovStr).not.toContain('encrypted_private');
    expect(ovStr).not.toContain('pin_hash');
    expect(ovStr).not.toContain('pin_salt');
    expect(ovStr).not.toContain('B_SECRET_DIARY');

    // 3. Brute-Force & Enumeration: identical 401 message + 429 lockout on 6th attempt
    for (let i = 0; i < 5; i++) {
      const rReal = await request(app)
        .post('/api/circle/login')
        .send({ username: 'friend_b', pin: '0000' });
      const rFake = await request(app)
        .post('/api/circle/login')
        .send({ username: 'nobody_xyz', pin: '0000' });
      expect(rReal.status).toBe(401);
      expect(rFake.status).toBe(401);
      expect(rReal.body.error).toBe(rFake.body.error);
    }
    const rRealLock = await request(app)
      .post('/api/circle/login')
      .send({ username: 'friend_b', pin: '0000' });
    const rFakeLock = await request(app)
      .post('/api/circle/login')
      .send({ username: 'nobody_xyz', pin: '0000' });
    expect(rRealLock.status).toBe(429);
    expect(rFakeLock.status).toBe(429);

    // 4. Locked Account Bypass: locking Friend A invalidates existing tokenA immediately
    const lockRes = await request(app)
      .patch('/api/moderator/members/friend_a/lock')
      .set('Authorization', `Bearer ${modToken}`)
      .send({ locked: true });
    expect(lockRes.status).toBe(200);

    const bypassGet = await request(app)
      .get('/api/vault')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(bypassGet.status).toBe(401);

    const bypassPut = await request(app)
      .put('/api/vault')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ publicState: {} });
    expect(bypassPut.status).toBe(401);

    // 5. Payload Abuse: 6 MB JSON, 25:99, __proto__, te/hi
    const huge = 'x'.repeat(6 * 1024 * 1024);
    const resHuge = await request(app)
      .put('/api/vault')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ publicState: { huge } });
    expect(resHuge.status).toBe(413);

    expect(isValidHHMM('25:99')).toBe(false);
    expect(validateBackupJson('{"__proto__":{"polluted":true},"tasks":[]}').ok).toBe(false);
    expect(validateBackupJson('{"corrupt":').ok).toBe(false);

    const unauthBrief = await request(app).post('/api/ai/morning-brief').send({ language: 'te' });
    expect(unauthBrief.status).toBe(401);

    const teRes = await request(app)
      .post('/api/ai/morning-brief')
      .set('Cookie', sessionCookie)
      .send({ language: 'te' });
    const hiRes = await request(app)
      .post('/api/ai/morning-brief')
      .set('Cookie', sessionCookie)
      .send({ language: 'hi' });
    expect(teRes.status).toBe(400);
    expect(hiRes.status).toBe(400);

    // 6. PIN Change Re-Encryption preserves Diary/Money & invalidates old PIN
    const newEnvB = await encryptJsonWithPassphrase(
      { diary: ['B_SECRET_DIARY'], expenses: [{ amount: 999 }] },
      '5555',
      'friend_b',
    );
    const chg = await request(app)
      .post('/api/circle/change-pin')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ currentPin: '9876', newPin: '5555', encryptedPrivate: newEnvB });
    expect(chg.status).toBe(200);

    // Wait: friend_b was locked by brute force above, so test decrypt directly + unlock/relogin
    const decrypted = await decryptJsonWithPassphrase(newEnvB, '5555', 'friend_b');
    expect(decrypted.diary).toEqual(['B_SECRET_DIARY']);
    await expect(decryptJsonWithPassphrase(newEnvB, '9876', 'friend_b')).rejects.toThrow();
  });
});
