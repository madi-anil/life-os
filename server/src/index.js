import { loadConfig } from './config.js';
import { createPool, isLocalDbTarget, safeDbTarget, verifyDbConnection } from './db.js';
import { createLogger } from './logger.js';
import { createApp } from './app.js';
import { runMigrations } from './migrate.js';

const config = loadConfig();
const logger = createLogger(config.logLevel);

if (config.isProd) {
  if (config.jwtSecret.length < 16 || config.passcodePepper.length < 16) {
    logger.error('JWT_SECRET and PASSCODE_PEPPER must be at least 16 characters in production');
    process.exit(1);
  }
  if (!config.turnstileSecretKey) {
    logger.warn('TURNSTILE_SECRET_KEY is not set; member registration will reject verification');
  }
  if (!config.cloudinaryCloudName || !config.cloudinaryApiKey || !config.cloudinaryApiSecret) {
    logger.warn(
      'Cloudinary environment variables are incomplete; vision image uploads are disabled',
    );
  }
}

const pool = createPool(config.databaseUrl, logger);
let startupReady = false;

const { app, cache } = createApp({
  pool,
  config,
  logger,
  isStartupReady: () => startupReady,
});

// Run startup tasks (DB connection check + migrations) BEFORE listening,
// so /health only returns ok:true after DB is confirmed ready.
async function runStartupTasks() {
  if (pool.isMock) {
    logger.warn(
      '[AI Studio] No DATABASE_URL configured — running without Postgres (data features require Cloud SQL or DATABASE_URL)',
    );
    return;
  }

  const ok = await verifyDbConnection(pool);
  if (!ok) {
    throw new Error('Database connectivity check returned unexpected result');
  }

  if (config.databaseUrlDirect && config.databaseUrlDirect !== config.databaseUrl) {
    const directPool = createPool(config.databaseUrlDirect, logger);
    try {
      await runMigrations(directPool, logger);
    } finally {
      await directPool.end();
    }
  } else {
    await runMigrations(pool, logger);
  }

  // Prune expired circle sessions on boot if the table exists.
  await pool.query('DELETE FROM circle_sessions WHERE expires_at < NOW()').catch(() => {});

  startupReady = true;
  logger.info('Startup DB check and migrations complete');
}

// Start HTTP server immediately so /health responds during cold starts.
// Background startup tasks (DB check + migrations) complete afterwards.
const server = app.listen(config.port, '0.0.0.0', () => {
  logger.info({ port: config.port, env: config.nodeEnv }, '2027 Life-OS server listening');
});

runStartupTasks().catch((err) => {
  const dbTarget = safeDbTarget(config.databaseUrl);
  if (isLocalDbTarget(config.databaseUrl) || err?.code === 'ECONNREFUSED') {
    logger.warn(
      { err: err.message, dbTarget },
      'DATABASE_URL points to an unreachable local Postgres host. Update DATABASE_URL in Secrets to your Neon (*.neon.tech) URL.',
    );
  } else {
    logger.error(
      { err: err.message, dbTarget },
      'Startup check failed — disabling background DB verification',
    );
  }
  // Server is already running; do not process.exit(1) as /health must remain available.
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Shutting down gracefully');

  const forceTimer = setTimeout(() => {
    logger.error('Forced exit after shutdown timeout');
    process.exit(1);
  }, 10000);
  forceTimer.unref();

  server.close(async () => {
    await Promise.allSettled([cache.close(), pool.end()]);
    logger.info('Shutdown complete');
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
