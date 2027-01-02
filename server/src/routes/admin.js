import { Router } from 'express';
import {
  adminMemberPatchSchema,
  adminResetPasscodeSchema,
  adminSettingsUpdateSchema,
  resolveEffectiveFeatures,
  userFeatureFlagsPatchSchema,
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
              feature_flags, last_login_at, theme_mode, created_at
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

  // Aggregate-only AI usage stats. NEVER returns message transcripts, filenames, or document contents.
  router.get('/ai-usage', async (_req, res) => {
    const [totalsRes, byModelRes] = await Promise.all([
      pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM ai_conversations) AS total_conversations,
           (SELECT COUNT(*)::int FROM ai_messages) AS total_messages,
           (SELECT COUNT(*)::int FROM ai_documents) AS total_documents,
           (SELECT COUNT(*)::int FROM ai_document_qa) AS total_doc_questions,
           (SELECT COUNT(DISTINCT user_id)::int FROM ai_conversations) AS active_chat_users,
           (SELECT COUNT(*)::int FROM planner_daily_entries) AS total_planner_days`,
      ),
      pool.query(
        `SELECT model, COUNT(*)::int AS count
         FROM ai_conversations
         GROUP BY model
         ORDER BY count DESC`,
      ),
    ]);
    return res.json({
      totals: totalsRes.rows[0] || {
        total_conversations: 0,
        total_messages: 0,
        total_documents: 0,
        total_doc_questions: 0,
        active_chat_users: 0,
        total_planner_days: 0,
      },
      conversations_by_model: byModelRes.rows,
    });
  });

  // Read-only dashboard preview for moderators.
  // Strictly allow-listed: NEVER returns diary_entries, expenses, budgets,
  // recurring_bills, ick_items, or credential hashes. Always writes an audit log.
  router.get('/members/:id/preview', async (req, res) => {
    const memberId = validate(uuidSchema, req.params.id);

    const memberRes = await pool.query(
      `SELECT id, username, name, role, is_active, theme_mode, last_login_at, created_at
       FROM users
       WHERE id = $1`,
      [memberId],
    );
    const member = memberRes.rows[0];
    if (!member) {
      throw new AppError(404, 'Member not found');
    }

    await pool.query(
      `INSERT INTO admin_audit_logs (admin_id, target_user_id, action, details)
       VALUES ($1, $2, 'preview_user_dashboard', $3::jsonb)`,
      [req.user.id, memberId, JSON.stringify({ path: req.originalUrl })],
    );

    const [tasksRes, habitsRes, goalsRes, calendarRes, moodRes, visionRes] = await Promise.all([
      pool.query(
        `SELECT id, title, status, on_board, task_date, start_time, end_time, goal_id
         FROM tasks
         WHERE user_id = $1
         ORDER BY task_date DESC NULLS LAST, updated_at DESC
         LIMIT 50`,
        [memberId],
      ),
      pool.query(
        `SELECT id, title, target_per_week, is_active, goal_id, created_at
         FROM habits
         WHERE user_id = $1
         ORDER BY created_at ASC
         LIMIT 50`,
        [memberId],
      ),
      pool.query(
        `SELECT id, title, color_token, created_at
         FROM goals
         WHERE user_id = $1
         ORDER BY created_at ASC`,
        [memberId],
      ),
      pool.query(
        `SELECT task_date, COUNT(*)::int AS task_count
         FROM tasks
         WHERE user_id = $1 AND task_date IS NOT NULL
         GROUP BY task_date
         ORDER BY task_date DESC
         LIMIT 60`,
        [memberId],
      ),
      pool.query(
        `SELECT log_date, mood_pixel, water_count, focus_minutes
         FROM daily_logs
         WHERE user_id = $1
         ORDER BY log_date DESC
         LIMIT 30`,
        [memberId],
      ),
      pool.query(
        `SELECT id, year, anchor_quote, categories, updated_at
         FROM vision_boards
         WHERE user_id = $1
         ORDER BY year DESC
         LIMIT 1`,
        [memberId],
      ),
    ]);

    return res.json({
      read_only: true,
      member,
      tasks: tasksRes.rows,
      habits: habitsRes.rows,
      goals: goalsRes.rows,
      calendar_dates: calendarRes.rows,
      mood_summary: moodRes.rows,
      vision_board: visionRes.rows[0] || null,
    });
  });

  router.get('/audit-logs', async (req, res) => {
    const rawLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 100 ? rawLimit : 20;
    const rawOffset = Number.parseInt(req.query.offset, 10);
    const offset = Number.isInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

    const [logsRes, countRes] = await Promise.all([
      pool.query(
        `SELECT a.id, a.admin_id, adm.name AS admin_name,
                a.target_user_id, tgt.name AS target_name,
                a.action, a.details, a.created_at
         FROM admin_audit_logs a
         JOIN users adm ON adm.id = a.admin_id
         JOIN users tgt ON tgt.id = a.target_user_id
         ORDER BY a.created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset],
      ),
      pool.query('SELECT COUNT(*)::int AS total FROM admin_audit_logs'),
    ]);

    const total = countRes.rows[0]?.total || 0;
    return res.json({
      logs: logsRes.rows,
      total,
      hasMore: offset + logsRes.rows.length < total,
    });
  });

  router.patch('/users/:id/features', async (req, res) => {
    const memberId = validate(uuidSchema, req.params.id);
    const body = validate(userFeatureFlagsPatchSchema, req.body);

    const { rows } = await pool.query(
      `UPDATE users
       SET feature_flags = COALESCE(feature_flags, '{}'::jsonb) || $2::jsonb
       WHERE id = $1
       RETURNING id, username, name, role, feature_flags`,
      [memberId, JSON.stringify(body)],
    );
    if (!rows[0]) {
      throw new AppError(404, 'Member not found');
    }
    return res.json({
      user: {
        ...rows[0],
        features: resolveEffectiveFeatures(rows[0].feature_flags),
      },
    });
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
