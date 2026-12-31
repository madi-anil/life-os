import { Link } from 'react-router';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleDashed,
  Wallet,
} from 'lucide-react';
import { formatINR, formatMonthLabel } from '../../lib/utils.js';
import { EXPENSE_CATEGORY_COLORS } from '../../lib/constants.js';

const HEALTH_META = {
  healthy: {
    label: 'Under budget',
    stroke: '#2F9E74',
    textClass: 'text-[var(--leaf-text)]',
    pillClass: 'bg-[#2F9E74]/14 text-[var(--leaf-text)]',
    glow: 'rgba(47, 158, 116, 0.24)',
    Icon: CheckCircle2,
  },
  near: {
    label: 'Near limit',
    stroke: '#F2A61D',
    textClass: 'text-[#925E04] dark:text-[#FFD27D]',
    pillClass: 'bg-[#F2A61D]/18 text-[#925E04] dark:text-[#FFD27D]',
    glow: 'rgba(242, 166, 29, 0.26)',
    Icon: AlertTriangle,
  },
  over: {
    label: 'Over budget',
    stroke: '#D6455D',
    textClass: 'text-[var(--rose-text)]',
    pillClass: 'bg-[#D6455D]/15 text-[var(--rose-text)]',
    glow: 'rgba(214, 69, 93, 0.28)',
    Icon: AlertCircle,
  },
  neutral: {
    label: 'No budget set',
    stroke: 'var(--text-muted)',
    textClass: 'text-[var(--text-muted)]',
    pillClass: 'bg-[var(--surface-muted)] text-[var(--text-muted)]',
    glow: null,
    Icon: CircleDashed,
  },
};

function budgetHealthStatus(spent, limit) {
  const numLimit = Number(limit) || 0;
  if (numLimit <= 0) return 'neutral';
  const pct = (Number(spent || 0) / numLimit) * 100;
  if (pct < 80) return 'healthy';
  if (pct <= 100) return 'near';
  return 'over';
}

export function SpendingWidget({ month, summary, budgets = [] }) {
  const total = Number(summary?.total ?? 0);
  const byCategory = summary?.byCategory ?? [];
  const budgetMap = new Map(budgets.map((b) => [b.category, Number(b.monthly_limit) || 0]));
  const maxVal = Math.max(
    1,
    ...byCategory.map((c) => Math.max(c.total, budgetMap.get(c.category) || 0)),
  );

  const totalBudget = budgets.reduce((acc, b) => {
    const limit = Number(b?.monthly_limit) || 0;
    return limit > 0 ? acc + limit : acc;
  }, 0);

  const rawPct = totalBudget > 0 ? (total / totalBudget) * 100 : 0;
  const ringPct = Math.max(0, Math.min(100, rawPct));
  const overallStatus = budgetHealthStatus(total, totalBudget);
  const overallMeta = HEALTH_META[overallStatus];
  const OverallIcon = overallMeta.Icon;

  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ringPct / 100);

  const cardGlowStyle = overallMeta.glow
    ? {
        boxShadow: `inset 0 1px 0 var(--glass-highlight), var(--glass-shadow), 0 0 22px -10px ${overallMeta.glow}`,
      }
    : undefined;

  return (
    <div
      data-tour-step="today-spending"
      className="frosted-card rounded-2xl p-5"
      style={cardGlowStyle}
    >
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/money"
          className="group inline-flex min-h-11 items-center gap-2 font-display text-base font-semibold text-[var(--text)] underline-offset-4 hover:underline"
        >
          <Wallet className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          <span>{formatMonthLabel(month)} spending</span>
          <ArrowRight
            className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
        <span className="text-xs font-medium text-[var(--text-muted)]">Money</span>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-3xl font-bold tabular-nums">{formatINR(total)}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${overallMeta.pillClass}`}
            >
              <OverallIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{overallMeta.label}</span>
            </span>
            {totalBudget > 0 && (
              <span className="text-xs tabular-nums text-[var(--text-muted)]">
                of {formatINR(totalBudget)} budget
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
            <svg className="h-12 w-12" viewBox="0 0 44 44" aria-hidden="true">
              <circle
                cx="22"
                cy="22"
                r={radius}
                fill="none"
                stroke="var(--surface-muted)"
                strokeWidth="4"
              />
              <circle
                cx="22"
                cy="22"
                r={radius}
                fill="none"
                stroke={overallMeta.stroke}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-500 ease-out"
                style={{ transform: 'rotate(-90deg)', transformOrigin: '50% 50%' }}
              />
            </svg>
            <span className="absolute text-[10px] font-bold tabular-nums text-[var(--text)]">
              {totalBudget > 0 ? `${Math.round(rawPct)}%` : '—'}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {byCategory.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No expenses logged yet this month.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {byCategory.slice(0, 3).map((item) => {
              const limit = budgetMap.get(item.category) || 0;
              const status = budgetHealthStatus(item.total, limit);
              const meta = HEALTH_META[status];
              const StatusIcon = meta.Icon;
              const over = status === 'over';
              const denom = limit > 0 ? Math.max(limit, item.total) : maxVal;
              const widthPct = Math.min(100, Math.max(0, (item.total / Math.max(1, denom)) * 100));

              return (
                <div
                  key={item.category}
                  className="muted-panel rounded-xl p-3.5"
                  style={meta.glow ? { boxShadow: `0 0 14px -8px ${meta.glow}` } : undefined}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-[var(--text)]">
                      {item.category}
                    </span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold ${meta.textClass}`}
                    >
                      <StatusIcon className="h-3 w-3" aria-hidden="true" />
                      <span>{meta.label}</span>
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium tabular-nums text-[var(--text)]">
                    {formatINR(item.total)}
                    {limit > 0 && (
                      <span className="font-normal text-[var(--text-muted)]">
                        {' '}
                        / {formatINR(limit)}
                      </span>
                    )}
                  </p>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                    <div
                      className="h-full rounded-full transition-all duration-500 ease-out"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: over
                          ? '#D6455D'
                          : EXPENSE_CATEGORY_COLORS[item.category] || 'var(--text)',
                        boxShadow: meta.glow ? `0 0 8px ${meta.glow}` : 'none',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
