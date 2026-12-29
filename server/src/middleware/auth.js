import { verifySessionToken } from '../services/crypto.js';
import { AppError } from './errors.js';

export function createAuthMiddleware(pool, config) {
  async function requireAuth(req, _res, next) {
    const token = req.cookies?.[config.cookieName];
    if (!token) {
      throw new AppError(401, 'Not logged in');
    }

    let payload;
    try {
      payload = verifySessionToken(token, config);
    } catch {
      throw new AppError(401, 'Session expired');
    }

    const { rows } = await pool.query(
      `SELECT id, username, name, role, is_active, locked_until, session_version,
              theme_mode, preferences, feature_flags, last_login_at, created_at
       FROM users
       WHERE id = $1`,
      [payload.sub],
    );

    const user = rows[0];
    if (!user) {
      throw new AppError(401, 'Not logged in');
    }
    if (!user.is_active) {
      throw new AppError(401, 'Account is disabled');
    }
    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      throw new AppError(401, 'Account is temporarily locked');
    }
    if (user.session_version !== payload.sv) {
      throw new AppError(401, 'Session invalidated');
    }

    req.user = user;
    next();
  }

  function requireAdmin(req, _res, next) {
    if (!req.user) {
      throw new AppError(401, 'Not logged in');
    }
    if (req.user.role !== 'admin') {
      throw new AppError(403, 'Admin access required');
    }
    next();
  }

  return { requireAuth, requireAdmin };
}
