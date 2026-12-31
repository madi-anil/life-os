import {
  BUDGET_BUCKETS,
  DEFAULT_TIMEZONE,
  computeMoneyPace,
  isoWeekBoundsInTz,
  monthDateBounds,
  todayInTz,
} from '@life-os/shared';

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

function getPreviousMonth(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

export async function getExpenseSummary(pool, userId, month, timeZone = DEFAULT_TIMEZONE) {
  const { start, end } = monthDateBounds(month);
  const prevMonth = getPreviousMonth(month);
  const { start: prevStart, end: prevEnd } = monthDateBounds(prevMonth);
  const today = todayInTz(new Date(), timeZone);
  const { weekStart, weekEnd } = isoWeekBoundsInTz(today, timeZone);

  const [mainRes, incomeRes, tagRes, paymentRes, weeklySpentRes, weeklyCapRes, rolloverRes] =
    await Promise.all([
      pool.query(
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
      ),
      pool.query(
        `SELECT COALESCE(ROUND(SUM(amount), 2), 0)::text AS income_total
         FROM expenses
         WHERE user_id = $1
           AND entry_type = 'income'
           AND spent_on >= $2::date
           AND spent_on <= $3::date`,
        [userId, start, end],
      ),
      pool.query(
        `SELECT t.tag,
                COALESCE(ROUND(SUM(e.amount), 2), 0)::text AS total,
                COUNT(*)::int AS count
         FROM expenses e
         CROSS JOIN LATERAL UNNEST(e.tags) AS t(tag)
         WHERE e.user_id = $1
           AND e.entry_type = 'expense'
           AND e.spent_on >= $2::date
           AND e.spent_on <= $3::date
         GROUP BY t.tag
         ORDER BY SUM(e.amount) DESC, t.tag ASC
         LIMIT 20`,
        [userId, start, end],
      ),
      pool.query(
        `SELECT payment_method,
                COALESCE(ROUND(SUM(amount), 2), 0)::text AS total,
                COUNT(*)::int AS count
         FROM expenses
         WHERE user_id = $1
           AND entry_type = 'expense'
           AND spent_on >= $2::date
           AND spent_on <= $3::date
         GROUP BY payment_method
         ORDER BY SUM(amount) DESC, payment_method ASC`,
        [userId, start, end],
      ),
      pool.query(
        `SELECT COALESCE(ROUND(SUM(amount), 2), 0)::text AS weekly_spent
         FROM expenses
         WHERE user_id = $1
           AND entry_type = 'expense'
           AND spent_on >= $2::date
           AND spent_on <= $3::date`,
        [userId, weekStart, weekEnd],
      ),
      pool.query(
        `SELECT COALESCE(ROUND(SUM(COALESCE(weekly_cap, 0)), 2), 0)::text AS weekly_cap
         FROM budgets
         WHERE user_id = $1`,
        [userId],
      ),
      pool.query(
        `WITH prev_expenses AS (
           SELECT category,
                  COALESCE(ROUND(SUM(amount), 2), 0) AS spent
           FROM expenses
           WHERE user_id = $1
             AND entry_type = 'expense'
             AND spent_on >= $2::date
             AND spent_on <= $3::date
           GROUP BY category
         )
         SELECT COALESCE(ROUND(SUM(GREATEST(0, b.monthly_limit - COALESCE(prev.spent, 0))), 2), 0)::text AS rollover_carry_in
         FROM budgets b
         LEFT JOIN prev_expenses prev ON prev.category = b.category
         WHERE b.user_id = $1
           AND b.rollover_enabled = true`,
        [userId, prevStart, prevEnd],
      ),
    ]);

  const rows = mainRes.rows;
  const categoryRows = rows.filter((row) => row.row_type === 'category');
  const totalRow = rows.find((row) => row.row_type === 'total') || { total: '0', budget: '0' };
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

  const { total, byCategory } = formatSummaryRows(categoryRows, totalRow);
  const totalBudget = Number(totalRow?.budget ?? 0);
  const incomeTotal = Number(incomeRes.rows[0]?.income_total ?? 0);
  const netCashflow = Number((incomeTotal - total).toFixed(2));
  const byTag = tagRes.rows.map((r) => ({
    tag: r.tag,
    total: Number(r.total),
    count: Number(r.count),
  }));
  const byPaymentMethod = paymentRes.rows.map((r) => ({
    payment_method: r.payment_method,
    total: Number(r.total),
    count: Number(r.count),
  }));
  const weeklySpent = Number(weeklySpentRes.rows[0]?.weekly_spent ?? 0);
  const weeklyCap = Number(weeklyCapRes.rows[0]?.weekly_cap ?? 0);
  const rolloverCarryIn = Number(rolloverRes.rows[0]?.rollover_carry_in ?? 0);

  const pace = computeMoneyPace({
    month,
    today,
    totalSpent: total,
    flexSpent: byBucket.flexible.spent,
    flexBudget: byBucket.flexible.budget,
    totalBudget,
    incomeTotal,
    weeklySpent,
    weeklyCap,
    rolloverCarryIn,
  });

  return {
    month,
    total,
    byCategory,
    byBucket,
    safeToSpend: byBucket.flexible.remaining,
    incomeTotal,
    netCashflow,
    byTag,
    byPaymentMethod,
    weeklySpent,
    weeklyCap,
    rolloverCarryIn,
    pace,
  };
}
