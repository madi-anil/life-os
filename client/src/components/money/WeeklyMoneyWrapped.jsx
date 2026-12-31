import { useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Flame,
  Lock,
  ShieldCheck,
  Sparkles,
  Tag,
} from 'lucide-react';
import { formatINR, formatMonthLabel } from '../../lib/utils.js';
import { Button } from '../ui/primitives.jsx';

const PAYMENT_METHOD_LABELS = {
  upi: 'UPI',
  card: 'Card',
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  other: 'Other',
};

function formatPaymentMethod(method) {
  const key = String(method || 'other').toLowerCase();
  return PAYMENT_METHOD_LABELS[key] || key.replace(/_/g, ' ');
}

export default function WeeklyMoneyWrapped({ summary, month }) {
  const [step, setStep] = useState(0);
  const touchStartRef = useRef(null);

  const safeSummary = summary || {};
  const pace = safeSummary.pace || {};
  const dailySafeToSpend = Number(pace.dailySafeToSpend ?? 0);
  const projectedMonthEndBurn = Number(pace.projectedMonthEndBurn ?? 0);
  const daysElapsed = pace.elapsedDays ?? pace.daysElapsed;
  const daysRemaining = pace.remainingDaysIST ?? pace.daysRemaining;

  const topCategory = safeSummary.byCategory?.[0] || null;
  const topTag = safeSummary.byTag?.[0] || null;
  const topTagName = topTag ? String(topTag.tag ?? topTag.name ?? '').replace(/^#+/, '') : '';
  const topTagTotal = Number(topTag?.total ?? topTag?.amount ?? 0);
  const topTagCount = Number(topTag?.count ?? 0);

  const byPaymentMethod = Array.isArray(safeSummary.byPaymentMethod)
    ? safeSummary.byPaymentMethod
    : [];
  const weeklySpent = Number(safeSummary.weeklySpent ?? 0);
  const weeklyCap = Number(safeSummary.weeklyCap ?? 0);
  const weeklyOver = weeklyCap > 0 && weeklySpent > weeklyCap;
  const weeklyPct = weeklyCap > 0 ? Math.max(0, Math.min(100, (weeklySpent / weeklyCap) * 100)) : 0;

  const incomeTotal = Number(safeSummary.incomeTotal ?? 0);
  const expenseTotal = Number(safeSummary.total ?? 0);
  const netCashflow = Number(safeSummary.netCashflow ?? incomeTotal - expenseTotal);
  const cashflowPositive = netCashflow >= 0;

  const cards = useMemo(
    () => [
      {
        id: 'pace',
        kicker: '1 of 4 · Month Pace',
        title: 'Daily Safe-to-Spend & Month-End Burn',
        Icon: Flame,
      },
      {
        id: 'leaders',
        kicker: '2 of 4 · Top Drivers',
        title: 'Top Category & Top #tag',
        Icon: Tag,
      },
      {
        id: 'methods',
        kicker: '3 of 4 · Channels & Leak Cap',
        title: 'Payment Methods & Weekly Cap',
        Icon: CreditCard,
      },
      {
        id: 'cashflow',
        kicker: '4 of 4 · Cashflow',
        title: 'Money In vs Money Out',
        Icon: Sparkles,
      },
    ],
    [],
  );

  const totalCards = cards.length;
  const currentCard = cards[step];
  const CardIcon = currentCard.Icon;

  function goPrev() {
    setStep((prev) => (prev > 0 ? prev - 1 : totalCards - 1));
  }

  function goNext() {
    setStep((prev) => (prev + 1 < totalCards ? prev + 1 : 0));
  }

  function handleTouchStart(event) {
    const touch = event.touches?.[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(event) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches?.[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) goNext();
      else goPrev();
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
    }
  }

  return (
    <section
      aria-label="Weekly Money Wrapped"
      data-testid="weekly-money-wrapped"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      className="frosted-card flex flex-col justify-between rounded-2xl p-5 focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {month ? formatMonthLabel(month) : 'This month'}
            </p>
            <h2 className="font-display text-lg font-semibold text-[var(--text)]">
              Weekly Money Wrapped
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/14 px-2.5 py-1 text-[11px] font-semibold text-[var(--leaf-text)]">
            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>On-Device · From Your Private Ledger</span>
          </span>
        </div>

        {/* Active story card */}
        <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#F2A61D]/18 text-[#925E04] dark:text-[#FFD27D]">
                <CardIcon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {currentCard.kicker}
                </p>
                <h3 className="font-display text-base font-semibold text-[var(--text)]">
                  {currentCard.title}
                </h3>
              </div>
            </div>
            <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          </div>

          {/* Card 1: Month Pace & Daily Safe-to-Spend */}
          {step === 0 && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                <p className="text-xs text-[var(--text-muted)]">Daily Safe-to-Spend</p>
                <p
                  data-testid="wrapped-daily-safe"
                  className={
                    dailySafeToSpend < 0
                      ? 'mt-1 font-display text-2xl font-bold tabular-nums text-[var(--rose-text)]'
                      : 'mt-1 font-display text-2xl font-bold tabular-nums text-[var(--leaf-text)]'
                  }
                >
                  {formatINR(dailySafeToSpend)}
                </p>
                <p className="mt-1 text-[11px] tabular-nums text-[var(--text-muted)]">
                  {Number.isFinite(Number(daysRemaining))
                    ? `${daysRemaining} day${daysRemaining === 1 ? '' : 's'} left in month`
                    : 'Flexible budget per day remaining'}
                </p>
              </div>
              <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                <p className="text-xs text-[var(--text-muted)]">Projected Month-End Burn</p>
                <p
                  data-testid="wrapped-projected-burn"
                  className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--text)]"
                >
                  {formatINR(projectedMonthEndBurn)}
                </p>
                <p className="mt-1 text-[11px] tabular-nums text-[var(--text-muted)]">
                  {Number.isFinite(Number(daysElapsed))
                    ? `Based on ${daysElapsed} day${daysElapsed === 1 ? '' : 's'} of spending`
                    : 'At current daily run-rate'}
                </p>
              </div>
            </div>
          )}

          {/* Card 2: Top Category & Top #tag */}
          {step === 1 && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                <p className="text-xs text-[var(--text-muted)]">Top category</p>
                {topCategory ? (
                  <>
                    <p className="mt-1 font-display text-xl font-bold text-[var(--text)]">
                      {topCategory.category}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--text)]">
                      {formatINR(topCategory.total)}
                      <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">
                        ({topCategory.count} {topCategory.count === 1 ? 'entry' : 'entries'})
                      </span>
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                    No category spend logged yet.
                  </p>
                )}
              </div>

              <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                <p className="text-xs text-[var(--text-muted)]">Top #tag</p>
                {topTagName ? (
                  <>
                    <p className="mt-1 font-display text-xl font-bold text-[var(--text)]">
                      #{topTagName}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--text)]">
                      {formatINR(topTagTotal)}
                      {topTagCount > 0 && (
                        <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">
                          ({topTagCount} {topTagCount === 1 ? 'entry' : 'entries'})
                        </span>
                      )}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                    Add #tags in Smart Capture to spot trends.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Card 3: Payment Methods & Weekly Leak Cap */}
          {step === 2 && (
            <div className="mt-4 space-y-3">
              <div>
                <p className="text-xs font-medium text-[var(--text-muted)]">Payment methods</p>
                {byPaymentMethod.length === 0 ? (
                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                    No transactions recorded yet this month.
                  </p>
                ) : (
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {byPaymentMethod.map((item) => {
                      const methodKey = item.payment_method ?? item.method ?? item.paymentMethod;
                      const amt = Number(item.total ?? item.amount ?? 0);
                      return (
                        <span
                          key={methodKey}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--text)]"
                        >
                          <span>{formatPaymentMethod(methodKey)}</span>
                          <span className="font-semibold tabular-nums">{formatINR(amt)}</span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[var(--text-muted)]">Weekly Leak Cap</span>
                  <span
                    className={
                      weeklyOver
                        ? 'font-semibold tabular-nums text-[var(--rose-text)]'
                        : 'font-semibold tabular-nums text-[var(--text)]'
                    }
                  >
                    {formatINR(weeklySpent)}
                    {weeklyCap > 0 ? ` / ${formatINR(weeklyCap)}` : ''}
                  </span>
                </div>
                {weeklyCap > 0 ? (
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                    <div
                      className="h-full rounded-full transition-all duration-500 ease-out"
                      style={{
                        width: `${weeklyPct}%`,
                        backgroundColor: weeklyOver ? '#D6455D' : '#2F9E74',
                      }}
                    />
                  </div>
                ) : (
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    Set a Weekly cap inside Budgets to guard discretionary weeks.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Card 4: Money In vs Money Out Net Strip */}
          {step === 3 && (
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                  <p className="flex items-center gap-1 text-xs text-[var(--leaf-text)]">
                    <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Money In</span>
                  </p>
                  <p className="mt-1 font-display text-xl font-bold tabular-nums text-[var(--leaf-text)]">
                    {formatINR(incomeTotal)}
                  </p>
                </div>
                <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                  <p className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Money Out</span>
                  </p>
                  <p className="mt-1 font-display text-xl font-bold tabular-nums text-[var(--text)]">
                    {formatINR(expenseTotal)}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5">
                <span className="text-xs font-semibold text-[var(--text-muted)]">Net cashflow</span>
                <span
                  className={
                    cashflowPositive
                      ? 'font-display text-lg font-bold tabular-nums text-[var(--leaf-text)]'
                      : 'font-display text-lg font-bold tabular-nums text-[var(--rose-text)]'
                  }
                >
                  {cashflowPositive ? '+' : ''}
                  {formatINR(netCashflow)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Navigation controls */}
      <div className="mt-4 flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={goPrev}
          aria-label="Previous wrapped card"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back</span>
        </Button>

        <div className="flex items-center gap-1.5" role="group" aria-label="Story card steps">
          {cards.map((card, index) => {
            const active = index === step;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setStep(index)}
                aria-label={`View card ${index + 1}: ${card.title}`}
                aria-current={active ? 'step' : undefined}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
              >
                <span
                  className={
                    active
                      ? 'h-2.5 w-6 rounded-full bg-[#F2A61D] transition-all'
                      : 'h-2.5 w-2.5 rounded-full bg-[var(--border)] transition-all'
                  }
                />
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={goNext}
          aria-label="Next wrapped card"
        >
          <span>Next</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}
