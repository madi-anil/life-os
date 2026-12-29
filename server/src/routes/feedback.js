import { Router } from 'express';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
  feedbackCreateSchema,
  feedbackPatchSchema,
  uuidSchema,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';

export function createFeedbackRouter({ pool, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.post('/', async (req, res) => {
    const body = validate(feedbackCreateSchema, req.body);
    const { rows } = await pool.query(
      `INSERT INTO feedback (user_id, category, message, page_path)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, category, message, page_path, status, created_at`,
      [req.user.id, body.category, body.message, body.page_path || ''],
    );
    return res.status(201).json({ feedback: rows[0] });
  });

  return router;
}

export function createAdminFeedbackRouter({ pool, requireAuth, requireAdmin }) {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  router.get('/', async (req, res) => {
    const conditions = [];
    const params = [];

    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      const st = req.query.status.trim();
      if (!FEEDBACK_STATUSES.includes(st)) {
        throw new AppError(400, 'Invalid status filter');
      }
      params.push(st);
      conditions.push(`f.status = $${params.length}`);
    }

    if (typeof req.query.category === 'string' && req.query.category.trim()) {
      const cat = req.query.category.trim();
      if (!FEEDBACK_CATEGORIES.includes(cat)) {
        throw new AppError(400, 'Invalid category filter');
      }
      params.push(cat);
      conditions.push(`f.category = $${params.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT f.id, f.user_id, u.username, u.name AS user_name, u.feature_flags AS user_feature_flags,
              f.category, f.message, f.page_path, f.status, f.created_at
       FROM feedback f
       JOIN users u ON u.id = f.user_id
       ${where}
       ORDER BY f.created_at DESC
       LIMIT 100`,
      params,
    );
    return res.json({ items: rows });
  });

  router.patch('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(feedbackPatchSchema, req.body);

    const { rows } = await pool.query(
      `UPDATE feedback
       SET status = $2
       WHERE id = $1
       RETURNING id, user_id, category, message, page_path, status, created_at`,
      [id, body.status],
    );
    if (!rows[0]) {
      throw new AppError(404, 'Feedback entry not found');
    }
    return res.json({ feedback: rows[0] });
  });

  return router;
}
