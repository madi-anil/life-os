import { Router } from 'express';
import { ickCreateSchema, ickUpdateSchema, uuidSchema } from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';

export function createIcksRouter({ pool, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, title, counter_goal, is_active, created_at
       FROM ick_items
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id],
    );
    return res.json({ icks: rows });
  });

  router.post('/', async (req, res) => {
    const body = validate(ickCreateSchema, req.body);
    const { rows } = await pool.query(
      `INSERT INTO ick_items (user_id, title, counter_goal)
       VALUES ($1, $2, $3)
       RETURNING id, title, counter_goal, is_active, created_at`,
      [req.user.id, body.title, body.counter_goal],
    );
    return res.status(201).json({ ick: rows[0] });
  });

  router.patch('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(ickUpdateSchema, req.body);

    const fields = [];
    const values = [];
    let idx = 1;

    if (body.title !== undefined) {
      fields.push(`title = $${idx++}`);
      values.push(body.title);
    }
    if (body.counter_goal !== undefined) {
      fields.push(`counter_goal = $${idx++}`);
      values.push(body.counter_goal);
    }
    if (body.is_active !== undefined) {
      fields.push(`is_active = $${idx++}`);
      values.push(body.is_active);
    }

    values.push(id, req.user.id);
    const { rows } = await pool.query(
      `UPDATE ick_items
       SET ${fields.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING id, title, counter_goal, is_active, created_at`,
      values,
    );
    if (!rows[0]) {
      throw new AppError(404, 'Ick item not found');
    }
    return res.json({ ick: rows[0] });
  });

  router.delete('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query('DELETE FROM ick_items WHERE id = $1 AND user_id = $2', [
      id,
      req.user.id,
    ]);
    if (rowCount === 0) {
      throw new AppError(404, 'Ick item not found');
    }
    return res.status(204).end();
  });

  return router;
}
