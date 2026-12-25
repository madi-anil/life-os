import { Router } from 'express';
import { changePasscodeSchema, loginSchema, registerSchema } from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';
import {
  clearSessionCookie,
  hashSecret,
  setSessionCookie,
  signSessionToken,
  verifySecret,
  verifyTurnstileToken,
} from '../services/crypto.js';

function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    role: row.role,
    theme_mode: row.theme_mode,
    last_login_at: row.last_login_at,
    created_at: row.created_at,
  };
}

export function createAuthRouter({ pool, config, requireAuth, authLimiter }) {
  const router = Router();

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
           RETURNING id, username, name, role, session_version, theme_mode, last_login_at, created_at`,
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
    return res.status(201).json({ user: publicUser(user) });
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
      throw new AppError(401, 'Invalid username or passcode');
    }

    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      throw new AppError(429, 'Account is locked for 15 minutes after too many failed attempts');
    }

    const ok = await verifySecret(user.passcode_hash, body.passcode, config.passcodePepper);
    if (!ok) {
      const nextAttempts = user.failed_attempts + 1;
      if (nextAttempts >= config.lockoutThreshold) {
        const lockUntil = new Date(Date.now() + config.lockoutDurationMs);
        await pool.query(
          `UPDATE users
           SET failed_attempts = $1, locked_until = $2, session_version = session_version + 1
           WHERE id = $3`,
          [nextAttempts, lockUntil, user.id],
        );
      } else {
        await pool.query(`UPDATE users SET failed_attempts = $1 WHERE id = $2`, [
          nextAttempts,
          user.id,
        ]);
      }
      throw new AppError(401, 'Invalid username or passcode');
    }

    const updated = await pool.query(
      `UPDATE users
       SET failed_attempts = 0, locked_until = NULL, last_login_at = now()
       WHERE id = $1
       RETURNING id, username, name, role, session_version, theme_mode, last_login_at, created_at`,
      [user.id],
    );

    const signedInUser = updated.rows[0];
    const token = signSessionToken(signedInUser, config);
    setSessionCookie(res, token, config);
    return res.json({ user: publicUser(signedInUser) });
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res, config);
    return res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req, res) => {
    return res.json({ user: publicUser(req.user) });
  });

  router.patch('/passcode', requireAuth, async (req, res) => {
    const body = validate(changePasscodeSchema, req.body);

    const { rows } = await pool.query('SELECT passcode_hash FROM users WHERE id = $1', [
      req.user.id,
    ]);
    const currentHash = rows[0]?.passcode_hash;
    const valid = currentHash
      ? await verifySecret(currentHash, body.currentPasscode, config.passcodePepper)
      : false;
    if (!valid) {
      throw new AppError(400, 'Validation failed', {
        currentPasscode: 'Current passcode is incorrect',
      });
    }

    const newHash = await hashSecret(body.newPasscode, config.passcodePepper);
    const updated = await pool.query(
      `UPDATE users
       SET passcode_hash = $1, session_version = session_version + 1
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
