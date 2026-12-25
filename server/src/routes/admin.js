import { Router } from 'express';
import {
  adminMemberPatchSchema,
  adminResetPasscodeSchema,
  adminSettingsUpdateSchema,
  uuidSchema,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';
import { hashSecret } from '../services/crypto.js';

export function createAdminRouter({ pool, config, metrics, requireAuth, requireAdmin }) {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  router.get('/members', async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT id, username, name, role, is_active, failed_attempts,
              locked_until, (locked_until IS NOT NULL AND locked_until > now()) AS is_locked,
              last_login_at, theme_mode, created_at
       FROM users
       ORDER BY created_at ASC`,
    );
    return res.json({ members: rows });
  });

  router.patch('/members/:id', async (req, res) => {
    const memberId = validate(uuidSchema, req.params.id);
    const body = validate(adminMemberPatchSchema, req.body);

    if (memberId === req.user.id && body.is_active === false) {
      throw new AppError(400, 'You cannot lock or disable your own account');
    }
    if (memberId === req.user.id && body.role && body.role !== 'admin') {
      throw new AppError(400, 'You cannot remove your own admin access');
    }

    const existing = await pool.query(
      `SELECT id, is_active, role, failed_attempts, locked_until FROM users WHERE id = $1`,
      [memberId],
    );
    if (!existing.rows[0]) {
      throw new AppError(404, 'Member not found');
    }

    const fields = [];
    const values = [];
    let idx = 1;
    let bumpSession = false;

    if (body.is_active !== undefined) {
      fields.push(`is_active = $${idx++}`);
      values.push(body.is_active);
      if (body.is_active === false) bumpSession = true;
    }
    if (body.unlock === true) {
      fields.push(`failed_attempts = 0`);
      fields.push(`locked_until = NULL`);
    }
    if (body.role !== undefined) {
      fields.push(`role = $${idx++}`);
      values.push(body.role);
      bumpSession = true;
    }
    if (bumpSession) {
      fields.push(`session_version = session_version + 1`);
    }

    values.push(memberId);
    const { rows } = await pool.query(
      `UPDATE users
       SET ${fields.join(', ')}
       WHERE id = $${idx}
       RETURNING id, username, name, role, is_active, failed_attempts,
                 locked_until, (locked_until IS NOT NULL AND locked_until > now()) AS is_locked,
                 last_login_at, theme_mode, created_at`,
      values,
    );

    return res.json({ member: rows[0] });
  });

  router.post('/members/:id/passcode', async (req, res) => {
    const memberId = validate(uuidSchema, req.params.id);
    const body = validate(adminResetPasscodeSchema, req.body);

    const newHash = await hashSecret(body.passcode, config.passcodePepper);
    const { rowCount } = await pool.query(
      `UPDATE users
       SET passcode_hash = $1,
           session_version = session_version + 1,
           failed_attempts = 0,
           locked_until = NULL
       WHERE id = $2`,
      [newHash, memberId],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Member not found');
    }
    return res.json({ ok: true });
  });

  router.get('/settings', async (_req, res) => {
    const [settingsRes, countRes] = await Promise.all([
      pool.query('SELECT max_members, feature_flags FROM group_settings WHERE id = true'),
      pool.query(`SELECT COUNT(*)::int AS count FROM users WHERE role = 'member'`),
    ]);
    const settings = settingsRes.rows[0] || { max_members: 10, feature_flags: {} };
    return res.json({
      max_members: settings.max_members,
      feature_flags: settings.feature_flags,
      member_count: countRes.rows[0]?.count || 0,
    });
  });

  router.put('/settings', async (req, res) => {
    const body = validate(adminSettingsUpdateSchema, req.body);

    const fields = [];
    const values = [];
    let idx = 1;

    if (body.max_members !== undefined) {
      fields.push(`max_members = $${idx++}`);
      values.push(body.max_members);
    }
    if (body.feature_flags !== undefined) {
      fields.push(`feature_flags = $${idx++}::jsonb`);
      values.push(JSON.stringify(body.feature_flags));
    }
    if (body.invite_code !== undefined) {
      const inviteHash = await hashSecret(body.invite_code, config.passcodePepper);
      fields.push(`invite_code_hash = $${idx}`);
      values.push(inviteHash);
    }

    const { rows } = await pool.query(
      `UPDATE group_settings
       SET ${fields.join(', ')}
       WHERE id = true
       RETURNING max_members, feature_flags`,
      values,
    );
    if (!rows[0]) {
      throw new AppError(404, 'Group settings not initialized');
    }
    return res.json(rows[0]);
  });

  router.get('/health', (_req, res) => {
    return res.json(metrics.snapshot());
  });

  // Never includes members' icks, expenses, or any passcode/invite hashes.
  router.get('/backup', async (_req, res) => {
    const [usersRes, settingsRes, countsRes] = await Promise.all([
      pool.query(
        `SELECT id, username, name, role, is_active, theme_mode, last_login_at, created_at
         FROM users
         ORDER BY created_at ASC`,
      ),
      pool.query('SELECT max_members, feature_flags FROM group_settings WHERE id = true'),
      pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM users) AS users_count,
           (SELECT COUNT(*)::int FROM tasks) AS tasks_count,
           (SELECT COUNT(*)::int FROM vision_boards) AS vision_boards_count,
           (SELECT COUNT(*)::int FROM daily_logs) AS daily_logs_count`,
      ),
    ]);

    const payload = {
      exported_at: new Date().toISOString(),
      group_settings: settingsRes.rows[0] || null,
      users: usersRes.rows,
      counts: countsRes.rows[0],
    };

    res.setHeader('Content-Disposition', 'attachment; filename="life-os-admin-backup.json"');
    return res.json(payload);
  });

  return router;
}
