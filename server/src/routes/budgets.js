import { Router } from 'express';
import { budgetsPutSchema } from '@life-os/shared';
import { withTransaction } from '../db.js';
import { validate } from '../middleware/errors.js';
import { bumpBudgetVersion } from '../services/cache.js';

function formatBudgetsResponse(rows) {
  const budgets = [];
  const buckets = {};
  for (const r of rows) {
    budgets.push({
      category: r.category,
      monthly_limit: Number(r.monthly_limit),
    });
    buckets[r.category] = r.bucket;
  }
  return { budgets, buckets };
}

export function createBudgetsRouter({ pool, cache, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT category, monthly_limit::text AS monthly_limit, bucket
       FROM budgets
       WHERE user_id = $1
       ORDER BY category ASC`,
      [req.user.id],
    );
    return res.json(formatBudgetsResponse(rows));
  });

  router.put('/', async (req, res) => {
    const body = validate(budgetsPutSchema, req.body);

    const rows = await withTransaction(pool, async (client) => {
      for (const item of body.budgets) {
        await client.query(
          `INSERT INTO budgets (user_id, category, monthly_limit, bucket)
           VALUES ($1, $2, $3::numeric, COALESCE($4, 'flexible'))
           ON CONFLICT (user_id, category)
           DO UPDATE SET monthly_limit = EXCLUDED.monthly_limit,
                         bucket = COALESCE($4, budgets.bucket)`,
          [req.user.id, item.category, item.monthly_limit.toFixed(2), item.bucket ?? null],
        );
      }
      const updated = await client.query(
        `SELECT category, monthly_limit::text AS monthly_limit, bucket
         FROM budgets
         WHERE user_id = $1
         ORDER BY category ASC`,
        [req.user.id],
      );
      return updated.rows;
    });

    await bumpBudgetVersion(cache, req.user.id);

    return res.json(formatBudgetsResponse(rows));
  });

  return router;
}
