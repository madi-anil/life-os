import { Router } from 'express';
import {
  MAX_GOALS_PER_USER,
  goalCreateSchema,
  goalUpdateSchema,
  uuidSchema,
} from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';

export function createGoalsRouter({ pool, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT
         g.id,
         g.title,
         g.color_token,
         g.created_at,
         COUNT(t.id)::int AS total_tasks,
         COUNT(t.id) FILTER (WHERE t.status = 'DONE')::int AS done_tasks,
         CASE
           WHEN COUNT(t.id) = 0 THEN 0
           ELSE ROUND((COUNT(t.id) FILTER (WHERE t.status = 'DONE'))::numeric * 100 / COUNT(t.id))::int
         END AS progress_pct
       FROM goals g
       LEFT JOIN tasks t ON t.goal_id = g.id AND t.user_id = g.user_id
       WHERE g.user_id = $1
       GROUP BY g.id, g.title, g.color_token, g.created_at
       ORDER BY g.created_at ASC`,
      [req.user.id],
    );

    return res.json({ goals: rows });
  });

  router.post('/', async (req, res) => {
    const body = validate(goalCreateSchema, req.body);

    const goal = await withTransaction(pool, async (client) => {
      // Lock the user's row so concurrent POST /api/goals requests cannot bypass max 5.
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);

      const countRes = await client.query(
        'SELECT COUNT(*)::int AS count FROM goals WHERE user_id = $1',
        [req.user.id],
      );
      if ((countRes.rows[0]?.count || 0) >= MAX_GOALS_PER_USER) {
        throw new AppError(409, `Maximum of ${MAX_GOALS_PER_USER} goals reached`);
      }

      const { rows } = await client.query(
        `INSERT INTO goals (user_id, title, color_token)
         VALUES ($1, $2, $3)
         RETURNING id, title, color_token, created_at`,
        [req.user.id, body.title, body.color_token],
      );

      return {
        ...rows[0],
        total_tasks: 0,
        done_tasks: 0,
        progress_pct: 0,
      };
    });

    return res.status(201).json({ goal });
  });

  router.patch('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(goalUpdateSchema, req.body);

    const fields = [];
    const values = [];
    let idx = 1;

    if (body.title !== undefined) {
      fields.push(`title = $${idx++}`);
      values.push(body.title);
    }
    if (body.color_token !== undefined) {
      fields.push(`color_token = $${idx++}`);
      values.push(body.color_token);
    }

    values.push(id, req.user.id);
    const { rows } = await pool.query(
      `WITH updated AS (
         UPDATE goals
         SET ${fields.join(', ')}
         WHERE id = $${idx++} AND user_id = $${idx}
         RETURNING id, user_id, title, color_token, created_at
       )
       SELECT
         u.id,
         u.title,
         u.color_token,
         u.created_at,
         COUNT(t.id)::int AS total_tasks,
         COUNT(t.id) FILTER (WHERE t.status = 'DONE')::int AS done_tasks,
         CASE
           WHEN COUNT(t.id) = 0 THEN 0
           ELSE ROUND((COUNT(t.id) FILTER (WHERE t.status = 'DONE'))::numeric * 100 / COUNT(t.id))::int
         END AS progress_pct
       FROM updated u
       LEFT JOIN tasks t ON t.goal_id = u.id AND t.user_id = u.user_id
       GROUP BY u.id, u.title, u.color_token, u.created_at`,
      values,
    );

    if (!rows[0]) {
      throw new AppError(404, 'Goal not found');
    }

    return res.json({ goal: rows[0] });
  });

  router.delete('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query('DELETE FROM goals WHERE id = $1 AND user_id = $2', [
      id,
      req.user.id,
    ]);
    if (rowCount === 0) {
      throw new AppError(404, 'Goal not found');
    }
    return res.status(204).end();
  });

  return router;
}
