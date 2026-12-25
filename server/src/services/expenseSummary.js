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

  const { rows } = await pool.query(
    `SELECT category,
            COALESCE(ROUND(SUM(amount), 2), 0)::text AS total,
            COUNT(*)::int AS count,
            GROUPING(category) AS is_grand_total
     FROM expenses
     WHERE user_id = $1
       AND spent_on >= $2::date
       AND spent_on <= $3::date
     GROUP BY GROUPING SETS ((category), ())
     ORDER BY GROUPING(category) ASC, SUM(amount) DESC NULLS LAST, category ASC`,
    [userId, start, end],
  );

  const categoryRows = rows.filter((row) => Number(row.is_grand_total) === 0);
  const totalRow = rows.find((row) => Number(row.is_grand_total) === 1) || { total: '0' };

  return {
    month,
    ...formatSummaryRows(categoryRows, totalRow),
  };
}
