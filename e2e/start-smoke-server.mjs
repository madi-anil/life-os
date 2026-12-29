import { createPool } from '../server/src/db.js';
import { runMigrations } from '../server/src/migrate.js';
import { createApp } from '../server/src/app.js';
import { hashSecret } from '../server/src/services/crypto.js';

const testDbUrl = process.env.TEST_DATABASE_URL;
if (!testDbUrl) {
  console.error('TEST_DATABASE_URL is required for smoke tests.');
  process.exit(1);
}

// Default to group Circle mode for e2e/smoke.spec.js unless explicitly overridden
// (e.g., ENABLE_GROUP_CIRCLE=false for e2e/solo-vault-feedback.spec.js).
if (process.env.ENABLE_GROUP_CIRCLE === undefined) {
  process.env.ENABLE_GROUP_CIRCLE = 'true';
}

const port = Number(process.env.SMOKE_PORT || 3100);
const config = {
  nodeEnv: 'test',
  isProd: false,
  isTest: true,
  port,
  timeZone: 'Asia/Kolkata',
  logLevel: 'silent',
  databaseUrl: testDbUrl,
  databaseUrlDirect: testDbUrl,
  redisUrl: '',
  jwtSecret: 'smoke-test-jwt-secret-key-at-least-32-chars',
  passcodePepper: 'smoke-test-pepper-key-at-least-32-chars',
  turnstileSecretKey: '1x0000000000000000000000000000000AA',
  cloudinaryCloudName: 'smoke-stub',
  cloudinaryApiKey: 'smoke-key',
  cloudinaryApiSecret: 'smoke-secret',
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

// Stub Turnstile siteverify cleanly inside the smoke server process so offline CI never flakes.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url).includes('challenges.cloudflare.com/turnstile/v0/siteverify')) {
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return realFetch(url, init);
};

const pool = createPool(testDbUrl);
await runMigrations(pool);
await pool.query(`
  TRUNCATE TABLE recurring_bills, weekly_circle_shares, budgets, expenses, daily_logs, habit_logs, habits, tasks, goals, vision_boards, ick_events, ick_items, users, group_settings
  RESTART IDENTITY CASCADE
`);
const inviteHash = await hashSecret('SMOKE-INVITE', config.passcodePepper);
await pool.query(
  `INSERT INTO group_settings (id, invite_code_hash, max_members, feature_flags)
   VALUES (true, $1, 20, '{}'::jsonb)`,
  [inviteHash],
);

const { app } = createApp({ pool, config });
const server = app.listen(port, '127.0.0.1', () => {
  console.log(`Smoke server ready on http://127.0.0.1:${port}`);
});

async function stop() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
