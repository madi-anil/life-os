import { Router } from 'express';
import { budgetsPutSchema } from '@life-os/shared';
import { withTransaction } from '../db.js';
import { validate } from '../middleware/errors.js';
import { bumpBudgetVersion } from '../services/cache.js';

function formatBudgetsResponse(rows) {
  const budgets = [];
  const buckets = {};
  const budgetDetails = [];
  for (const r of rows) {
    const monthlyLimit = Number(r.monthly_limit);
    const weeklyCap =
      r.weekly_cap !== null && r.weekly_cap !== undefined ? Number(r.weekly_cap) : null;
    const rolloverEnabled = Boolean(r.rollover_enabled);
    budgets.push({
      category: r.category,
      monthly_limit: monthlyLimit,
    });
    buckets[r.category] = r.bucket;
    budgetDetails.push({
      category: r.category,
      monthly_limit: monthlyLimit,
      bucket: r.bucket,
      weekly_cap: weeklyCap,
      rollover_enabled: rolloverEnabled,
    });
  }
  return { budgets, buckets, budgetDetails };
}

export function createBudgetsRouter({ pool, cache, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT category,
              monthly_limit::text AS monthly_limit,
              bucket,
              weekly_cap::text AS weekly_cap,
              rollover_enabled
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
        const hasWeeklyCap = item.weekly_cap !== undefined;
        const weeklyCapVal =
          hasWeeklyCap && item.weekly_cap !== null ? item.weekly_cap.toFixed(2) : null;
        const hasRollover = item.rollover_enabled !== undefined;
        const rolloverVal = hasRollover ? Boolean(item.rollover_enabled) : null;

        await client.query(
          `INSERT INTO budgets (
             user_id, category, monthly_limit, bucket, weekly_cap, rollover_enabled
           )
           VALUES (
             $1,
             $2,
             $3::numeric,
             COALESCE($4, 'flexible'),
             $6::numeric,
             COALESCE($8::boolean, false)
           )
           ON CONFLICT (user_id, category)
           DO UPDATE SET monthly_limit = EXCLUDED.monthly_limit,
                         bucket = COALESCE($4, budgets.bucket),
                         weekly_cap = CASE
                           WHEN $5::boolean THEN $6::numeric
                           ELSE budgets.weekly_cap
                         END,
                         rollover_enabled = CASE
                           WHEN $7::boolean THEN $8::boolean
                           ELSE budgets.rollover_enabled
                         END`,
          [
            req.user.id,
            item.category,
            item.monthly_limit.toFixed(2),
            item.bucket ?? null,
            hasWeeklyCap,
            weeklyCapVal,
            hasRollover,
            rolloverVal,
          ],
        );
      }
      const updated = await client.query(
        `SELECT category,
                monthly_limit::text AS monthly_limit,
                bucket,
                weekly_cap::text AS weekly_cap,
                rollover_enabled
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
