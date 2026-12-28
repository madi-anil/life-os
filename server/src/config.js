import { DEFAULT_TIMEZONE } from '@life-os/shared';

function readInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readPortalPath(raw) {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '/moderator';
  const withSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  const trimmed = withSlash.replace(/\/+$/, '');
  return /^\/[A-Za-z0-9/_-]+$/.test(trimmed) && trimmed !== '/' ? trimmed : '/moderator';
}

export function loadConfig() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';

  return {
    nodeEnv,
    isProd,
    isTest: nodeEnv === 'test',
    port: readInt('PORT', 3000),
    timeZone: process.env.APP_TIMEZONE || DEFAULT_TIMEZONE,
    adminPortalPath: readPortalPath(process.env.ADMIN_PORTAL_PATH),
    logLevel: process.env.LOG_LEVEL || (nodeEnv === 'test' ? 'silent' : 'info'),
    databaseUrl: process.env.DATABASE_URL || '',
    databaseUrlDirect: process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL || '',
    redisUrl: process.env.REDIS_URL || '',
    jwtSecret: process.env.JWT_SECRET || (isProd ? '' : 'dev-only-jwt-secret-change-me-in-env'),
    passcodePepper:
      process.env.PASSCODE_PEPPER || (isProd ? '' : 'dev-only-passcode-pepper-change-me'),
    turnstileSecretKey: process.env.TURNSTILE_SECRET_KEY || '',
    cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
    cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    appUrl: process.env.APP_URL || '',
    authRateLimitMax: readInt('AUTH_RATE_LIMIT_MAX', 10),
    authRateLimitWindowMs: readInt('AUTH_RATE_LIMIT_WINDOW_MS', 15 * 60 * 1000),
    apiRateLimitMax: readInt('API_RATE_LIMIT_MAX', 300),
    apiRateLimitWindowMs: readInt('API_RATE_LIMIT_WINDOW_MS', 60 * 1000),
    cookieName: 'life_os_session',
    cookieMaxAgeMs: 7 * 24 * 60 * 60 * 1000,
    maxBodyBytes: '100kb',
    lockoutThreshold: 5,
    lockoutDurationMs: 15 * 60 * 1000,
    externalTimeoutMs: 5000,
  };
}
