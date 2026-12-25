import { rateLimit, ipKeyGenerator } from 'express-rate-limit';

function tooManyHandler(_req, res) {
  res.status(429).json({ error: 'Too many requests. Please try again later.' });
}

export function createRateLimiters(config) {
  const authLimiter = rateLimit({
    windowMs: config.authRateLimitWindowMs,
    max: config.authRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator(req) {
      const ip = ipKeyGenerator(req.ip || '');
      const rawUser = req.user?.username ?? req.body?.username;
      const username = typeof rawUser === 'string' ? rawUser.trim().toLowerCase() : '';
      return `${ip}:${username}`;
    },
    handler: tooManyHandler,
  });

  const apiLimiter = rateLimit({
    windowMs: config.apiRateLimitWindowMs,
    max: config.apiRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator(req) {
      if (req.user?.id) return `user:${req.user.id}`;
      return `ip:${ipKeyGenerator(req.ip || '')}`;
    },
    handler: tooManyHandler,
  });

  return { authLimiter, apiLimiter };
}
