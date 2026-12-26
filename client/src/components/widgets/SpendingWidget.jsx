import { Link } from 'react-router';
import { ArrowRight, Wallet } from 'lucide-react';
import { formatINR, formatMonthLabel } from '../../lib/utils.js';
import { EXPENSE_CATEGORY_COLORS } from '../../lib/constants.js';

export function SpendingWidget({ month, summary, budgets = [] }) {
  const total = summary?.total ?? 0;
  const byCategory = summary?.byCategory ?? [];
  const budgetMap = new Map(budgets.map((b) => [b.category, b.monthly_limit]));
  const maxVal = Math.max(1, ...byCategory.map((c) => c.total));

  return (
    <div className="flat-panel rounded-2xl p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Wallet className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          <h3 className="font-display text-base font-semibold">
            {formatMonthLabel(month)} spending
          </h3>
        </div>
        <Link
          to="/money"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-[var(--text)] underline-offset-4 hover:underline"
        >
          Open
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <p className="mt-1 font-display text-3xl font-bold tabular-nums">{formatINR(total)}</p>

      {byCategory.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--text-muted)]">No expenses logged yet this month.</p>
      ) : (
        <div className="mt-4 space-y-2.5">
          {byCategory.slice(0, 3).map((item) => {
            const limit = budgetMap.get(item.category);
            const over = limit > 0 && item.total > limit;
            const widthPct = Math.min(100, (item.total / (over ? item.total : maxVal)) * 100);
            return (
              <div key={item.category}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text)]">{item.category}</span>
                  <span
                    className={
                      over
                        ? 'font-semibold text-[var(--rose-text)] tabular-nums'
                        : 'text-[var(--text-muted)] tabular-nums'
                    }
                  >
                    {formatINR(item.total)}
                    {limit > 0 ? ` / ${formatINR(limit)}` : ''}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: over
                        ? '#D6455D'
                        : EXPENSE_CATEGORY_COLORS[item.category] || 'var(--text)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
