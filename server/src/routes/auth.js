import { Router } from 'express';
import {
  changePasscodeSchema,
  loginSchema,
  normalizeUserPreferences,
  registerSchema,
  resolveEffectiveFeatures,
} from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';
import {
  burnDummySecretVerify,
  clearSessionCookie,
  hashSecret,
  setSessionCookie,
  signSessionToken,
  verifySecret,
  verifyTurnstileToken,
} from '../services/crypto.js';

function publicUser(row, config) {
  const userOverrides =
    row.feature_flags && typeof row.feature_flags === 'object' && !Array.isArray(row.feature_flags)
      ? row.feature_flags
      : {};
  const rawPrefs =
    row.preferences && typeof row.preferences === 'object' && !Array.isArray(row.preferences)
      ? row.preferences
      : {};
  const normalizedPrefs = normalizeUserPreferences(rawPrefs);
  const preferences = {
    ...normalizedPrefs,
    ...(rawPrefs.vibeCompanion &&
    typeof rawPrefs.vibeCompanion === 'object' &&
    !Array.isArray(rawPrefs.vibeCompanion)
      ? { vibeCompanion: rawPrefs.vibeCompanion }
      : {}),
    ...(Array.isArray(rawPrefs.navHiddenModules)
      ? { navHiddenModules: rawPrefs.navHiddenModules }
      : {}),
  };
  const base = {
    id: row.id,
    username: row.username,
    name: row.name,
    role: row.role,
    theme_mode: row.theme_mode,
    preferences,
    feature_flags: userOverrides,
    features: resolveEffectiveFeatures(userOverrides),
    last_login_at: row.last_login_at,
    created_at: row.created_at,
  };
  if (row.role === 'admin') {
    base.admin_portal_path = config?.adminPortalPath || '/moderator';
  }
  return base;
}

export function createAuthRouter({ pool, config, requireAuth, authLimiter, apiLimiter }) {
  const router = Router();
  const limitApi = apiLimiter || ((_req, _res, next) => next());

  async function recordFailedAttempt(userId) {
    const lockUntil = new Date(Date.now() + config.lockoutDurationMs);
    const { rows } = await pool.query(
      `UPDATE users
       SET failed_attempts = failed_attempts + 1,
           locked_until = CASE
             WHEN failed_attempts + 1 >= $1 THEN $2
             ELSE locked_until
           END,
           session_version = CASE
             WHEN failed_attempts + 1 >= $1 THEN session_version + 1
             ELSE session_version
           END
       WHERE id = $3
       RETURNING failed_attempts`,
      [config.lockoutThreshold, lockUntil, userId],
    );
    return (rows[0]?.failed_attempts || 0) >= config.lockoutThreshold;
  }

  router.post('/register', authLimiter, async (req, res) => {
    const body = validate(registerSchema, req.body);

    let turnstileOk;
    try {
      turnstileOk = await verifyTurnstileToken(body.turnstileToken, req.ip, config);
    } catch {
      throw new AppError(400, 'Verification timed out. Please try again.');
    }
    if (!turnstileOk) {
      throw new AppError(400, 'Verification failed. Please try again.');
    }

    const passcodeHash = await hashSecret(body.passcode, config.passcodePepper);

    const user = await withTransaction(pool, async (client) => {
      const settingsRes = await client.query(
        'SELECT invite_code_hash, max_members FROM group_settings WHERE id = true FOR UPDATE',
      );
      const settings = settingsRes.rows[0];
      if (!settings) {
        throw new AppError(400, 'Registration is not configured yet');
      }

      const inviteOk = await verifySecret(
        settings.invite_code_hash,
        body.inviteCode,
        config.passcodePepper,
      );
      if (!inviteOk) {
        throw new AppError(400, 'Validation failed', { inviteCode: 'Invalid invite code' });
      }

      const countRes = await client.query(
        `SELECT COUNT(*)::int AS count FROM users WHERE role = 'member'`,
      );
      if ((countRes.rows[0]?.count || 0) >= settings.max_members) {
        throw new AppError(409, 'This group has reached its member limit');
      }

      try {
        const insertRes = await client.query(
          `INSERT INTO users (username, name, passcode_hash, role, last_login_at)
           VALUES ($1, $2, $3, 'member', now())
           RETURNING id, username, name, role, session_version, theme_mode, preferences, feature_flags, last_login_at, created_at`,
          [body.username.toLowerCase(), body.name, passcodeHash],
        );
        return insertRes.rows[0];
      } catch (err) {
        if (err?.code === '23505') {
          throw new AppError(409, 'Username is already taken');
        }
        throw err;
      }
    });

    const token = signSessionToken(user, config);
    setSessionCookie(res, token, config);
    return res.status(201).json({ user: publicUser(user, config) });
  });

  router.post('/login', authLimiter, async (req, res) => {
    const body = validate(loginSchema, req.body);

    const { rows } = await pool.query(
      `SELECT id, username, name, passcode_hash, role, is_active, failed_attempts,
              locked_until, session_version, theme_mode, last_login_at, created_at
       FROM users
       WHERE LOWER(username) = LOWER($1)`,
      [body.username],
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      await burnDummySecretVerify(body.passcode, config.passcodePepper);
      throw new AppError(401, 'Invalid username or passcode');
    }

    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      await burnDummySecretVerify(body.passcode, config.passcodePepper);
      throw new AppError(429, 'Account is locked for 15 minutes after too many failed attempts');
    }

    const ok = await verifySecret(user.passcode_hash, body.passcode, config.passcodePepper);
    if (!ok) {
      await recordFailedAttempt(user.id);
      throw new AppError(401, 'Invalid username or passcode');
    }

    const updated = await pool.query(
      `UPDATE users
       SET failed_attempts = 0, locked_until = NULL, last_login_at = now()
       WHERE id = $1
       RETURNING id, username, name, role, session_version, theme_mode, preferences, feature_flags, last_login_at, created_at`,
      [user.id],
    );

    const signedInUser = updated.rows[0];
    const token = signSessionToken(signedInUser, config);
    setSessionCookie(res, token, config);
    return res.json({ user: publicUser(signedInUser, config) });
  });

  router.post('/logout', limitApi, (_req, res) => {
    clearSessionCookie(res, config);
    return res.json({ ok: true });
  });

  router.get('/me', requireAuth, limitApi, (req, res) => {
    return res.json({ user: publicUser(req.user, config) });
  });

  router.patch('/passcode', requireAuth, authLimiter, limitApi, async (req, res) => {
    const body = validate(changePasscodeSchema, req.body);

    const { rows } = await pool.query('SELECT passcode_hash FROM users WHERE id = $1', [
      req.user.id,
    ]);
    const currentHash = rows[0]?.passcode_hash;
    const valid = currentHash
      ? await verifySecret(currentHash, body.currentPasscode, config.passcodePepper)
      : false;
    if (!valid) {
      const locked = await recordFailedAttempt(req.user.id);
      if (locked) {
        clearSessionCookie(res, config);
        throw new AppError(429, 'Account is locked for 15 minutes after too many failed attempts');
      }
      throw new AppError(400, 'Validation failed', {
        currentPasscode: 'Current passcode is incorrect',
      });
    }

    const newHash = await hashSecret(body.newPasscode, config.passcodePepper);
    const updated = await pool.query(
      `UPDATE users
       SET passcode_hash = $1,
           failed_attempts = 0,
           locked_until = NULL,
           session_version = session_version + 1
       WHERE id = $2
       RETURNING id, role, session_version`,
      [newHash, req.user.id],
    );

    const token = signSessionToken(updated.rows[0], config);
    setSessionCookie(res, token, config);
    return res.json({ ok: true });
  });

  return router;
}
