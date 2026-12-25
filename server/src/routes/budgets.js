import { Router } from 'express';
import { budgetsPutSchema } from '@life-os/shared';
import { withTransaction } from '../db.js';
import { validate } from '../middleware/errors.js';

export function createBudgetsRouter({ pool, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT category, monthly_limit::text AS monthly_limit
       FROM budgets
       WHERE user_id = $1
       ORDER BY category ASC`,
      [req.user.id],
    );
    return res.json({
      budgets: rows.map((r) => ({
        category: r.category,
        monthly_limit: Number(r.monthly_limit),
      })),
    });
  });

  router.put('/', async (req, res) => {
    const body = validate(budgetsPutSchema, req.body);

    const rows = await withTransaction(pool, async (client) => {
      for (const item of body.budgets) {
        await client.query(
          `INSERT INTO budgets (user_id, category, monthly_limit)
           VALUES ($1, $2, $3::numeric)
           ON CONFLICT (user_id, category)
           DO UPDATE SET monthly_limit = EXCLUDED.monthly_limit`,
          [req.user.id, item.category, item.monthly_limit.toFixed(2)],
        );
      }
      const updated = await client.query(
        `SELECT category, monthly_limit::text AS monthly_limit
         FROM budgets
         WHERE user_id = $1
         ORDER BY category ASC`,
        [req.user.id],
      );
      return updated.rows;
    });

    return res.json({
      budgets: rows.map((r) => ({
        category: r.category,
        monthly_limit: Number(r.monthly_limit),
      })),
    });
  });

  return router;
}
