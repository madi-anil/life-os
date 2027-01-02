import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { createHttpLogger, createLogger } from './logger.js';
import { createMetricsCollector } from './metrics.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createErrorHandler } from './middleware/errors.js';
import { createRateLimiters } from './middleware/rateLimit.js';
import { createAuthRouter } from './routes/auth.js';
import { createAdminRouter } from './routes/admin.js';
import { createAiRouter } from './routes/ai.js';
import { createAiChatDocsRouter } from './routes/aiChatDocs.js';
import { createPlannerRouter } from './routes/planner.js';
import { createCircleVaultRouter } from './routes/circleVault.js';
import { createGoalsRouter } from './routes/goals.js';
import { createHabitsRouter } from './routes/habits.js';
import { createIcksRouter } from './routes/icks.js';
import { createVisionRouter } from './routes/vision.js';
import { createDiaryRouter } from './routes/diary.js';
import { createTasksRouter } from './routes/tasks.js';
import { createExpensesRouter } from './routes/expenses.js';
import { createMoneyRouter } from './routes/money.js';
import { createBudgetsRouter } from './routes/budgets.js';
import { createRecurringBillsRouter } from './routes/recurringBills.js';
import { createSplitsRouter } from './routes/splits.js';
import { createCircleRouter } from './routes/circle.js';
import { createAdminFeedbackRouter, createFeedbackRouter } from './routes/feedback.js';
import { createLogsRouter } from './routes/logs.js';
import { createMeRouter } from './routes/me.js';
import { createWorkspaceRouter } from './routes/workspace.js';
import { createTrackerRouter } from './routes/tracker.js';
import { createBlueprintRouter } from './routes/blueprint.js';
import { createWardrobeRouter } from './routes/wardrobe.js';
import { createImportantDaysRouter } from './routes/importantDays.js';
import { createMoneyPlanRouter } from './routes/moneyPlan.js';
import {
  isLocalDbTarget,
  isNeonConnectionString,
  safeDbTarget,
  verifyDbConnection,
} from './db.js';
import { createCache } from './services/cache.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

export function createApp({
  pool,
  config,
  logger: providedLogger,
  cache: providedCache,
  isStartupReady = () => true,
}) {
  const logger = providedLogger || createLogger(config.logLevel);
  const cache = providedCache || createCache(config.redisUrl, logger);
  const metrics = createMetricsCollector();
  const { requireAuth, requireAdmin } = createAuthMiddleware(pool, config);
  const { authLimiter, apiLimiter } = createRateLimiters(config);

  const app = express();

  // Render terminates TLS behind one proxy; trust it so rate limits & cookies see real client IPs.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: false,
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://challenges.cloudflare.com'],
          frameSrc: ["'self'", 'https://challenges.cloudflare.com'],
          imgSrc: ["'self'", 'https://res.cloudinary.com', 'data:', 'blob:'],
          mediaSrc: ["'self'", 'blob:', 'data:'],
          connectSrc: [
            "'self'",
            'https://api.cloudinary.com',
            'https://res.cloudinary.com',
            'https://challenges.cloudflare.com',
          ],
          fontSrc: ["'self'", 'data:'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          workerSrc: ["'self'", 'blob:'],
          manifestSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: [
            "'self'",
            'https://aistudio.google.com',
            'https://*.google.com',
            'https://*.googleusercontent.com',
            'https://*.run.app',
          ],
          upgradeInsecureRequests: null,
        },
      },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  app.use(compression());

  app.use(compression());
  app.use(createHttpLogger(logger));
  app.use(cookieParser());
  const defaultJsonParser = express.json({ limit: config.maxBodyBytes });
  const scanJsonParser = express.json({ limit: '512kb' });
  const importJsonParser = express.json({ limit: '1mb' });
  app.use((req, res, next) => {
    if (
      req.method === 'POST' &&
      (req.path === '/api/wardrobe/scan-photo' || req.path === '/api/money/scan')
    ) {
      return scanJsonParser(req, res, next);
    }
    if (
      req.method === 'POST' &&
      (req.path === '/api/expenses/import' || req.path === '/api/money/scan-statement')
    ) {
      return importJsonParser(req, res, next);
    }
    return defaultJsonParser(req, res, next);
  });

  // Record 15-minute request, error and p95 metrics (skip lightweight /health probe).
  app.use((req, res, next) => {
    if (req.path === '/health' || req.path === '/api/health') {
      return next();
    }
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const elapsedMs = Number(process.hrtime.bigint() - start) / 1_000_000;
      metrics.record(elapsedMs, res.statusCode);
    });
    return next();
  });

  // /health MUST NOT query Postgres so Render health probes stay fast and resilient.
  const healthHandler = (_req, res) => {
    res.json({
      ok: true,
      startupReady: Boolean(isStartupReady()),
      geminiConfigured: Boolean(config.geminiApiKey),
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  };
  const healthDbHandler = async (_req, res) => {
    try {
      const ok = await verifyDbConnection(pool);
      if (!ok) {
        return res.status(503).json({
          ok: false,
          db: pool.isMock ? 'unconfigured' : 'unreachable',
        });
      }
      return res.json({ ok: true, db: 'ok' });
    } catch (err) {
      const isLocal = isLocalDbTarget(config.databaseUrl);
      const isNeon = isNeonConnectionString(config.databaseUrl);
      let reason = 'connection_error';
      if (isLocal && err?.code === 'ECONNREFUSED') reason = 'localhost_refused';
      else if (err?.code === '28P01') reason = 'auth_failed';
      else if (err?.code === '3D000') reason = 'database_not_found';
      else if (err?.code === 'ENOTFOUND') reason = 'dns_not_found';
      else if (err?.code === 'ETIMEDOUT' || err?.name === 'TimeoutError') reason = 'timeout';
      else if (err?.code === 'ECONNREFUSED') reason = 'connection_refused';
      else if (err?.code) reason = `pg_${String(err.code).replace(/[^A-Za-z0-9_]/g, '')}`;
      logger?.warn(
        {
          reason,
          code: err?.code,
          dbTarget: safeDbTarget(config.databaseUrl),
          driver: isNeon ? 'neon-wss' : 'pg-tcp',
        },
        'Health DB check failed',
      );
      const rawDirect = (process.env.DATABASE_URL_DIRECT || '').trim();
      const rawMain = (process.env.DATABASE_URL || '').trim();
      return res.status(503).json({
        ok: false,
        db: 'error',
        reason,
        driver: isNeon ? 'neon-wss' : 'pg-tcp',
        dbConfigured: Boolean(rawMain),
        dbIsLocal: isLocalDbTarget(rawMain),
        dbIsNeon: isNeonConnectionString(rawMain),
        directConfigured: Boolean(rawDirect),
        directIsLocal: isLocalDbTarget(rawDirect),
        directIsNeon: isNeonConnectionString(rawDirect),
      });
    }
  };

  app.get('/health', healthHandler);
  app.get('/health/db', healthDbHandler);

  const api = express.Router();
  api.get('/health', healthHandler);
  api.get('/health/db', healthDbHandler);

  // Run requireAuth before apiLimiter on protected routers so apiLimiter keys on req.user.id.
  const passThroughAuth = (_req, _res, next) => next();
  const protectedMiddlewares = [requireAuth, apiLimiter];

  // Bearer-token Friend Circle Vault & Moderator Circle routes (mounted before cookie-auth routers).
  api.use(createCircleVaultRouter({ pool, config, apiLimiter }));
  api.use(
    '/ai',
    ...protectedMiddlewares,
    createAiChatDocsRouter({ config, pool }),
    createAiRouter({ config, pool, requireAuth: passThroughAuth }),
  );
  api.use(
    '/planner',
    ...protectedMiddlewares,
    createPlannerRouter({ pool, config, requireAuth: passThroughAuth }),
  );

  api.use('/auth', createAuthRouter({ pool, config, requireAuth, authLimiter, apiLimiter }));
  const adminRouter = createAdminRouter({
    pool,
    config,
    metrics,
    requireAuth: passThroughAuth,
    requireAdmin,
  });
  adminRouter.use(
    '/feedback',
    createAdminFeedbackRouter({ pool, requireAuth: passThroughAuth, requireAdmin }),
  );
  api.use('/moderator', ...protectedMiddlewares, adminRouter);
  api.use('/admin', ...protectedMiddlewares, adminRouter);
  api.use(
    '/feedback',
    ...protectedMiddlewares,
    createFeedbackRouter({ pool, requireAuth: passThroughAuth }),
  );
  api.use(
    '/goals',
    ...protectedMiddlewares,
    createGoalsRouter({ pool, requireAuth: passThroughAuth }),
  );
  api.use(
    '/habits',
    ...protectedMiddlewares,
    createHabitsRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/icks',
    ...protectedMiddlewares,
    createIcksRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/vision',
    ...protectedMiddlewares,
    createVisionRouter({ pool, config, cache, requireAuth: passThroughAuth }),
  );
  api.use(
    '/diary',
    ...protectedMiddlewares,
    createDiaryRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/tasks',
    ...protectedMiddlewares,
    createTasksRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/expenses',
    ...protectedMiddlewares,
    createExpensesRouter({ pool, config, cache, requireAuth: passThroughAuth }),
  );
  api.use(
    '/money',
    ...protectedMiddlewares,
    createMoneyRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/budgets',
    ...protectedMiddlewares,
    createBudgetsRouter({ pool, cache, requireAuth: passThroughAuth }),
  );
  api.use(
    '/recurring-bills',
    ...protectedMiddlewares,
    createRecurringBillsRouter({ pool, config, cache, requireAuth: passThroughAuth }),
  );
  api.use(
    '/money-plan',
    ...protectedMiddlewares,
    createMoneyPlanRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/splits',
    ...protectedMiddlewares,
    createSplitsRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/circle',
    ...protectedMiddlewares,
    createCircleRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/logs',
    ...protectedMiddlewares,
    createLogsRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/me',
    ...protectedMiddlewares,
    createMeRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/workspace',
    ...protectedMiddlewares,
    createWorkspaceRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/tracker',
    ...protectedMiddlewares,
    createTrackerRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/blueprint',
    ...protectedMiddlewares,
    createBlueprintRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/wardrobe',
    ...protectedMiddlewares,
    createWardrobeRouter({ pool, config, requireAuth: passThroughAuth }),
  );
  api.use(
    '/important-days',
    ...protectedMiddlewares,
    createImportantDaysRouter({ pool, config, requireAuth: passThroughAuth }),
  );

  // Unknown /api routes return JSON 404 before the SPA fallback.
  api.use(apiLimiter, (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use('/api', api);

  // Serve built React app from the same origin (no CORS needed).
  if (fs.existsSync(CLIENT_DIST)) {
    app.use(
      express.static(CLIENT_DIST, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      }),
    );

    app.use('/assets', (_req, res) => res.status(404).end());

    // Express 5 wildcard syntax: bare '*' crashes.
    app.get('/{*splat}', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({ ok: true, message: '2027 Life-OS API running (client build not found)' });
    });
  }

  app.use(createErrorHandler(logger));

  return { app, logger, cache, metrics };
}
