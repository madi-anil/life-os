import { loadConfig } from './config.js';
import { createPool, verifyDbConnection } from './db.js';
import { createLogger } from './logger.js';
import { createApp } from './app.js';

const config = loadConfig();
const logger = createLogger(config.logLevel);

if (config.isProd && (!config.jwtSecret || !config.passcodePepper)) {
  logger.error('JWT_SECRET and PASSCODE_PEPPER must be set in production');
  process.exit(1);
}

let pool;
try {
  pool = createPool(config.databaseUrl, logger);
  const ok = await verifyDbConnection(pool);
  if (!ok) {
    throw new Error('Database connectivity check returned unexpected result');
  }
} catch (err) {
  logger.error({ err: err.message }, 'Startup database check failed; exiting');
  await pool?.end().catch(() => {});
  process.exit(1);
}

const { app, cache } = createApp({ pool, config, logger });

const server = app.listen(config.port, () => {
  logger.info({ port: config.port, env: config.nodeEnv }, '2027 Life-OS server listening');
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
