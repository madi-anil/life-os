import { BUDGET_BUCKETS, monthDateBounds } from '@life-os/shared';

/**
 * Formats an already-SQL-rounded decimal string to a clean 2-decimal number.
 * Never sums amounts in JavaScript; Postgres does all arithmetic.
 */
export function formatSummaryRows(rows, totalRow) {
  const byCategory = rows.map((row) => ({
    category: row.category,
    total: Number(row.total),
    count: Number(row.count),
  }));
  const total = Number(totalRow?.total ?? 0);
  return { total, byCategory };
}

export async function getExpenseSummary(pool, userId, month) {
  const { start, end } = monthDateBounds(month);

  const { rows } = await pool.query(
    `WITH monthly_expenses AS (
       SELECT category,
              COALESCE(ROUND(SUM(amount), 2), 0) AS spent,
              COUNT(*)::int AS count
       FROM expenses
       WHERE user_id = $1
         AND entry_type = 'expense'
         AND spent_on >= $2::date
         AND spent_on <= $3::date
       GROUP BY category
     ),
     user_budgets AS (
       SELECT category, monthly_limit, bucket
       FROM budgets
       WHERE user_id = $1
     ),
     combined AS (
       SELECT COALESCE(e.category, b.category) AS category,
              COALESCE(e.spent, 0) AS spent,
              COALESCE(e.count, 0) AS count,
              COALESCE(b.monthly_limit, 0) AS budget,
              COALESCE(b.bucket, 'flexible') AS bucket
       FROM monthly_expenses e
       FULL OUTER JOIN user_budgets b ON e.category = b.category
     ),
     all_buckets AS (
       SELECT unnest(ARRAY['fixed', 'non_monthly', 'flexible']) AS bucket
     ),
     bucket_agg AS (
       SELECT ab.bucket,
              COALESCE(ROUND(SUM(c.spent), 2), 0) AS spent,
              COALESCE(ROUND(SUM(c.budget), 2), 0) AS budget,
              COALESCE(ROUND(SUM(c.budget) - SUM(c.spent), 2), 0) AS remaining
       FROM all_buckets ab
       LEFT JOIN combined c ON c.bucket = ab.bucket
       GROUP BY ab.bucket
     )
     SELECT 'category' AS row_type,
            c.category,
            NULL::text AS bucket,
            ROUND(c.spent, 2)::text AS total,
            ROUND(c.budget, 2)::text AS budget,
            ROUND(c.budget - c.spent, 2)::text AS remaining,
            c.count,
            c.spent AS sort_amt
     FROM combined c
     WHERE c.count > 0
     UNION ALL
     SELECT 'bucket' AS row_type,
            NULL::text AS category,
            ba.bucket,
            ba.spent::text AS total,
            ba.budget::text AS budget,
            ba.remaining::text AS remaining,
            0 AS count,
            0::numeric AS sort_amt
     FROM bucket_agg ba
     UNION ALL
     SELECT 'total' AS row_type,
            NULL::text AS category,
            NULL::text AS bucket,
            COALESCE(ROUND(SUM(c.spent), 2), 0)::text AS total,
            COALESCE(ROUND(SUM(c.budget), 2), 0)::text AS budget,
            COALESCE(ROUND(SUM(c.budget) - SUM(c.spent), 2), 0)::text AS remaining,
            COALESCE(SUM(c.count), 0)::int AS count,
            0::numeric AS sort_amt
     FROM combined c
     ORDER BY row_type ASC, sort_amt DESC, category ASC`,
    [userId, start, end],
  );

  const categoryRows = rows.filter((row) => row.row_type === 'category');
  const totalRow = rows.find((row) => row.row_type === 'total') || { total: '0' };
  const bucketRows = rows.filter((row) => row.row_type === 'bucket');

  const byBucket = {};
  for (const bucket of BUDGET_BUCKETS) {
    const found = bucketRows.find((r) => r.bucket === bucket);
    byBucket[bucket] = {
      spent: Number(found?.total ?? 0),
      budget: Number(found?.budget ?? 0),
      remaining: Number(found?.remaining ?? 0),
    };
  }

  return {
    month,
    ...formatSummaryRows(categoryRows, totalRow),
    byBucket,
    safeToSpend: byBucket.flexible.remaining,
  };
}
