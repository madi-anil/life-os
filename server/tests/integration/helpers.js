import request from 'supertest';
import { createPool } from '../../src/db.js';
import { runMigrations } from '../../src/migrate.js';
import { createApp } from '../../src/app.js';
import { createCache } from '../../src/services/cache.js';
import { hashSecret } from '../../src/services/crypto.js';

export function requireTestDbUrl() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      'TEST_DATABASE_URL is required for integration tests. Tests erase all data and refuse to run without it.',
    );
  }
  return url;
}

export function createTestConfig() {
  return {
    nodeEnv: 'test',
    isProd: false,
    isTest: true,
    port: 0,
    timeZone: 'Asia/Kolkata',
    logLevel: 'silent',
    databaseUrl: requireTestDbUrl(),
    databaseUrlDirect: requireTestDbUrl(),
    redisUrl: '',
    jwtSecret: 'integration-test-jwt-secret-key-123456',
    passcodePepper: 'integration-test-pepper-key-123456',
    turnstileSecretKey: '1x0000000000000000000000000000000AA',
    cloudinaryCloudName: 'test-cloud',
    cloudinaryApiKey: 'test-api-key',
    cloudinaryApiSecret: 'test-api-secret-never-leak',
    authRateLimitMax: 200,
    authRateLimitWindowMs: 60_000,
    apiRateLimitMax: 1000,
    apiRateLimitWindowMs: 60_000,
    cookieName: 'life_os_session',
    cookieMaxAgeMs: 7 * 24 * 60 * 60 * 1000,
    maxBodyBytes: '100kb',
    lockoutThreshold: 5,
    lockoutDurationMs: 15 * 60 * 1000,
    externalTimeoutMs: 5000,
  };
}

export async function setupTestContext() {
  const config = createTestConfig();
  const pool = createPool(config.databaseUrl);
  await runMigrations(pool);
  const cache = createCache('', null);
  const { app } = createApp({ pool, config, cache });
  return { pool, config, app };
}

export async function resetDatabase(
  pool,
  config,
  { inviteCode = 'TEST-INVITE', maxMembers = 10 } = {},
) {
  await pool.query(`
    TRUNCATE TABLE admin_audit_logs, diary_entries, recurring_bills, weekly_circle_shares, budgets, expenses, credit_cards, loan_emis, savings_goals, split_settlements, split_expenses, split_group_members, split_groups, daily_logs, habit_logs, habits, tasks, goals, vision_boards, ick_events, ick_items, users, group_settings
    RESTART IDENTITY CASCADE
  `);
  const inviteHash = await hashSecret(inviteCode, config.passcodePepper);
  await pool.query(
    `INSERT INTO group_settings (id, invite_code_hash, max_members, feature_flags)
     VALUES (true, $1, $2, '{}'::jsonb)`,
    [inviteHash, maxMembers],
  );
}

export async function createUser(
  pool,
  config,
  { username, name, passcode = '1234', role = 'member' },
) {
  const hash = await hashSecret(passcode, config.passcodePepper);
  const { rows } = await pool.query(
    `INSERT INTO users (username, name, passcode_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, username, name, role`,
    [username.toLowerCase(), name, hash, role],
  );
  return rows[0];
}

export async function loginAgent(app, username, passcode = '1234') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ username, passcode });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${username}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { agent, user: res.body.user };
}
