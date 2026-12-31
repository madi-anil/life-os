import { useMemo } from 'react';
import { Award, Ghost, Sparkles, TrendingDown } from 'lucide-react';
import { WARDROBE_CATEGORIES, computeWardrobeInsights } from '@life-os/shared';
import { Button, Card } from '../ui/primitives.jsx';
import { EmptyState } from '../states/States.jsx';
import { WardrobeItemThumb } from './ClosetTab.jsx';
import { CATEGORY_LABELS, formatRupeesWhole } from '../../hooks/useWardrobeQueries.js';
import { formatReadableDate } from '../../lib/utils.js';

export function InsightsTab({ user, items = [], onStyleItem }) {
  const insights = useMemo(
    () => computeWardrobeInsights(items, new Date().toISOString()),
    [items],
  );

  const maxCategoryCount = useMemo(
    () => Math.max(1, ...WARDROBE_CATEGORIES.map((cat) => insights.categoryCounts[cat] || 0)),
    [insights.categoryCounts],
  );

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Sparkles}
        title="No insights yet"
        description="Add items, prices, and wears in Your Closet to see cost-per-wear and closet ghosts."
      />
    );
  }

  const kpis = [
    { label: 'Total Items', value: String(insights.totalItems), hint: 'Active pieces' },
    { label: 'Total Wears', value: String(insights.totalWears), hint: 'Logged wears' },
    {
      label: 'Average CPW',
      value:
        insights.averageCostPerWear !== null
          ? formatRupeesWhole(insights.averageCostPerWear)
          : '—',
      hint: 'Across priced worn pieces',
    },
    {
      label: 'Closet Ghosts',
      value: String(insights.closetGhosts.length),
      hint: 'Unworn or > 60d stale',
    },
  ];

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="frosted-card p-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">{kpi.label}</p>
            <p className="mt-1 font-display text-2xl font-bold text-[var(--text)]">{kpi.value}</p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{kpi.hint}</p>
          </Card>
        ))}
      </div>

      {/* Category Distribution */}
      <Card className="frosted-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-[var(--text)]">
            Wardrobe Breakdown
          </h2>
          {insights.totalValue > 0 && (
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Estimated value: {formatRupeesWhole(insights.totalValue)}
            </span>
          )}
        </div>
        <div className="space-y-2.5">
          {WARDROBE_CATEGORIES.filter((cat) => (insights.categoryCounts[cat] || 0) > 0).map(
            (cat) => {
              const count = insights.categoryCounts[cat] || 0;
              const pct = Math.round((count / maxCategoryCount) * 100);
              return (
                <div key={cat} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text)]">
                      {CATEGORY_LABELS[cat] || cat}
                    </span>
                    <span className="text-[var(--text-muted)]">{count}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div
                      className="h-full rounded-full bg-[#F2A61D]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            },
          )}
        </div>
      </Card>

      {/* Best Value + Most Worn */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="frosted-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <TrendingDown className="h-5 w-5 text-[var(--leaf-text)]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[var(--text)]">
              Best-Value Pieces
            </h2>
          </div>

          {insights.bestValue.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              Add purchase prices and log a few wears to rank your best value items.
            </p>
          ) : (
            <div className="space-y-2.5">
              {insights.bestValue.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-2.5"
                >
                  <WardrobeItemThumb
                    userId={user?.id}
                    item={item}
                    sizeClass="h-12 w-12"
                    iconClass="h-5 w-5"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[var(--text)]">{item.name}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {item.wearCount} wears • {formatRupeesWhole(item.purchasePrice)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#2F9E74]/15 px-2.5 py-1 text-xs font-semibold text-[var(--leaf-text)]">
                    {formatRupeesWhole(item.costPerWear)}/wear
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="frosted-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[var(--text)]">
              Most-Worn Favorites
            </h2>
          </div>

          {insights.mostWorn.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              Tap +1 Wear on pieces you reach for to build your favorites ranking.
            </p>
          ) : (
            <div className="space-y-2.5">
              {insights.mostWorn.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-2.5"
                >
                  <WardrobeItemThumb
                    userId={user?.id}
                    item={item}
                    sizeClass="h-12 w-12"
                    iconClass="h-5 w-5"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[var(--text)]">{item.name}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {CATEGORY_LABELS[item.category] || item.category}
                      {item.costPerWear !== null
                        ? ` • ${formatRupeesWhole(item.costPerWear)}/wear`
                        : ''}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#F2A61D]/20 px-2.5 py-1 text-xs font-semibold text-[var(--text)]">
                    {item.wearCount} {item.wearCount === 1 ? 'wear' : 'wears'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Closet Ghosts */}
      <Card className="frosted-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Ghost className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text)]">
              Unworn Items &amp; Closet Ghosts
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Never worn or not worn in over 60 days — jump straight into Dress Me with one locked.
            </p>
          </div>
        </div>

        {insights.closetGhosts.length === 0 ? (
          <p className="text-sm text-[var(--leaf-text)] font-medium">
            Every active piece has been worn recently. Great rotation!
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {insights.closetGhosts.map((item) => {
              const lastLabel =
                item.wearCount === 0
                  ? 'Never worn'
                  : item.lastWornAt
                    ? `Last worn ${formatReadableDate(String(item.lastWornAt).slice(0, 10))}`
                    : 'Not worn recently';
              return (
                <article
                  key={item.id}
                  className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3"
                >
                  <div className="flex items-center gap-3">
                    <WardrobeItemThumb
                      userId={user?.id}
                      item={item}
                      sizeClass="h-14 w-14"
                      iconClass="h-6 w-6"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-[var(--text)]">
                        {item.name}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)]">{lastLabel}</p>
                      {item.purchasePrice !== null && (
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Paid {formatRupeesWhole(item.purchasePrice)}
                        </p>
                      )}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={() => onStyleItem?.(item.id)}
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Style This Item
                  </Button>
                </article>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
