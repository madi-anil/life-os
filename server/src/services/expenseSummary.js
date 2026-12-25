import { monthDateBounds } from '@life-os/shared';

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

  const [catResult, totalResult] = await Promise.all([
    pool.query(
      `SELECT category,
              ROUND(SUM(amount), 2)::text AS total,
              COUNT(*)::int AS count
       FROM expenses
       WHERE user_id = $1
         AND spent_on >= $2::date
         AND spent_on <= $3::date
       GROUP BY category
       ORDER BY SUM(amount) DESC, category ASC`,
      [userId, start, end],
    ),
    pool.query(
      `SELECT COALESCE(ROUND(SUM(amount), 2), 0)::text AS total
       FROM expenses
       WHERE user_id = $1
         AND spent_on >= $2::date
         AND spent_on <= $3::date`,
      [userId, start, end],
    ),
  ]);

  return {
    month,
    ...formatSummaryRows(catResult.rows, totalResult.rows[0]),
  };
}
