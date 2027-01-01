import { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Landmark,
  Lock,
  Plus,
  Repeat,
  ShieldCheck,
  Target,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { computeEmiScheduleMetrics } from '@life-os/shared';
import {
  useConvertSubscription,
  useCreateCreditCard,
  useCreateLoanEmi,
  useCreateSavingsGoal,
  useDeleteCreditCard,
  useDeleteLoanEmi,
  useDeleteSavingsGoal,
  useMoneyPlanOverview,
  useUpdateCreditCard,
  useUpdateLoanEmi,
  useUpdateSavingsGoal,
} from '../../hooks/useMoneyPlanQueries.js';

function formatInr(amount) {
  const n = Number(amount) || 0;
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function utilBadgeClass(status) {
  if (status === 'high') {
    return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
  }
  if (status === 'watch') {
    return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
  }
  return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
}

function utilBarClass(status) {
  if (status === 'high') return 'bg-rose-500';
  if (status === 'watch') return 'bg-amber-500';
  return 'bg-emerald-500';
}

const INPUT_CLS =
  'w-full rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-zinc-900 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40';
const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50';
const BTN_SUBTLE =
  'inline-flex items-center justify-center gap-1 rounded-lg border border-black/15 dark:border-white/15 px-2.5 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50';

export default function PlanHubTab() {
  const { data, isLoading, isError, refetch } = useMoneyPlanOverview();

  const createCard = useCreateCreditCard();
  const updateCard = useUpdateCreditCard();
  const deleteCard = useDeleteCreditCard();

  const createEmi = useCreateLoanEmi();
  const updateEmi = useUpdateLoanEmi();
  const deleteEmi = useDeleteLoanEmi();

  const createGoal = useCreateSavingsGoal();
  const updateGoal = useUpdateSavingsGoal();
  const deleteGoal = useDeleteSavingsGoal();

  const convertSub = useConvertSubscription();

  const [showCardForm, setShowCardForm] = useState(false);
  const [cardForm, setCardForm] = useState({
    name: '',
    last4: '',
    credit_limit: '',
    current_balance: '0',
    due_day: '15',
    statement_day: '',
  });

  const [showEmiForm, setShowEmiForm] = useState(false);
  const [emiForm, setEmiForm] = useState({
    title: '',
    principal: '',
    annual_rate_pct: '9.5',
    tenure_months: '36',
    paid_months: '0',
    emi_amount: '',
    due_day: '5',
  });
  const [prepayInputs, setPrepayInputs] = useState({});

  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalForm, setGoalForm] = useState({
    title: '',
    target_amount: '',
    current_amount: '0',
    monthly_contribution: '0',
    target_date: '',
  });

  const handleAddCard = async (e) => {
    e.preventDefault();
    try {
      await createCard.mutateAsync({
        name: cardForm.name.trim(),
        last4: cardForm.last4.trim() || null,
        credit_limit: Number(cardForm.credit_limit),
        current_balance: Number(cardForm.current_balance || 0),
        due_day: Number(cardForm.due_day),
        statement_day: cardForm.statement_day ? Number(cardForm.statement_day) : null,
      });
      toast.success('Credit card added');
      setCardForm({
        name: '',
        last4: '',
        credit_limit: '',
        current_balance: '0',
        due_day: '15',
        statement_day: '',
      });
      setShowCardForm(false);
    } catch (err) {
      toast.error(err?.message || 'Could not add card');
    }
  };

  const handleAddEmi = async (e) => {
    e.preventDefault();
    try {
      await createEmi.mutateAsync({
        title: emiForm.title.trim(),
        principal: Number(emiForm.principal),
        annual_rate_pct: Number(emiForm.annual_rate_pct),
        tenure_months: Number(emiForm.tenure_months),
        paid_months: Number(emiForm.paid_months || 0),
        emi_amount: Number(emiForm.emi_amount),
        due_day: Number(emiForm.due_day || 5),
      });
      toast.success('Loan EMI added');
      setEmiForm({
        title: '',
        principal: '',
        annual_rate_pct: '9.5',
        tenure_months: '36',
        paid_months: '0',
        emi_amount: '',
        due_day: '5',
      });
      setShowEmiForm(false);
    } catch (err) {
      toast.error(err?.message || 'Could not add EMI');
    }
  };

  const handleAddGoal = async (e) => {
    e.preventDefault();
    try {
      await createGoal.mutateAsync({
        title: goalForm.title.trim(),
        target_amount: Number(goalForm.target_amount),
        current_amount: Number(goalForm.current_amount || 0),
        monthly_contribution: Number(goalForm.monthly_contribution || 0),
        target_date: goalForm.target_date || null,
      });
      toast.success('Savings goal added');
      setGoalForm({
        title: '',
        target_amount: '',
        current_amount: '0',
        monthly_contribution: '0',
        target_date: '',
      });
      setShowGoalForm(false);
    } catch (err) {
      toast.error(err?.message || 'Could not add savings goal');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="frosted-card h-28 animate-pulse rounded-2xl" />
        <div className="h-44 animate-pulse rounded-2xl border border-black/10 dark:border-white/10" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-center">
        <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
          Could not load Plan Hub data.
        </p>
        <button type="button" onClick={() => refetch()} className={`${BTN_SUBTLE} mt-3`}>
          Retry
        </button>
      </div>
    );
  }

  const summary = data?.summary || {};
  const cards = data?.creditCards || [];
  const emis = data?.loanEmis || [];
  const goals = data?.savingsGoals || [];
  const subs = data?.subscriptions || [];

  return (
    <div className="space-y-6">
      {/* Top Glass Summary Strip */}
      <section className="frosted-card rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Plan Hub</h2>
            <p className="text-xs opacity-75">
              Credit cards, loan EMIs, savings goals, and auto-detected subscriptions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-700 dark:text-emerald-300">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Your Private Ledger
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-sky-700 dark:text-sky-300">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              On-Device Prepay Math
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-black/10 dark:border-white/10 bg-white/60 dark:bg-zinc-950/40 p-3">
            <p className="text-[11px] opacity-70">Card Utilization</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {summary.overallUtilizationPct ?? 0}%
            </p>
            <p className="text-[11px] opacity-70 tabular-nums">
              {formatInr(summary.totalCardBalance)} / {formatInr(summary.totalCardLimit)}
            </p>
          </div>
          <div className="rounded-xl border border-black/10 dark:border-white/10 bg-white/60 dark:bg-zinc-950/40 p-3">
            <p className="text-[11px] opacity-70">Monthly EMIs</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {formatInr(summary.totalMonthlyEmi)}
            </p>
            <p className="text-[11px] opacity-70 tabular-nums">
              Rem. {formatInr(summary.totalRemainingPrincipal)}
            </p>
          </div>
          <div className="rounded-xl border border-black/10 dark:border-white/10 bg-white/60 dark:bg-zinc-950/40 p-3">
            <p className="text-[11px] opacity-70">Savings Progress</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {formatInr(summary.totalSavingsCurrent)}
            </p>
            <p className="text-[11px] opacity-70 tabular-nums">
              Target {formatInr(summary.totalSavingsTarget)}
            </p>
          </div>
          <div className="rounded-xl border border-black/10 dark:border-white/10 bg-white/60 dark:bg-zinc-950/40 p-3">
            <p className="text-[11px] opacity-70">Detected Subs (Annual)</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {formatInr(summary.detectedAnnualizedCost)}
            </p>
            <p className="text-[11px] opacity-70 tabular-nums">
              {summary.detectedSubscriptionsCount ?? 0} untracked found
            </p>
          </div>
        </div>
      </section>

      {/* Auto-Detected Subscriptions */}
      <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-950 p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Repeat className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Auto-Detected Subscriptions</h3>
          </div>
          <span className="text-xs opacity-65">Last 180 days · ±5% monthly cadence</span>
        </div>

        {subs.length === 0 ? (
          <p className="text-xs opacity-70">
            No untracked recurring subscriptions detected yet. Charges repeating across 2+ months
            will appear here automatically.
          </p>
        ) : (
          <div className="divide-y divide-black/10 dark:divide-white/10">
            {subs.map((sub) => (
              <div
                key={sub.key}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{sub.title}</p>
                  <p className="text-xs opacity-70 tabular-nums">
                    ~{formatInr(sub.averageAmount)}/mo · {formatInr(sub.annualizedCost)}/yr ·{' '}
                    {sub.occurrences} charges · every ~{sub.avgIntervalDays}d
                  </p>
                </div>
                <button
                  type="button"
                  disabled={convertSub.isPending}
                  onClick={async () => {
                    try {
                      await convertSub.mutateAsync({
                        title: sub.title,
                        amount: sub.averageAmount,
                        category: sub.category || 'Bills',
                        due_day: sub.suggestedDueDay || 1,
                      });
                      toast.success(`Added ${sub.title} to Recurring Bills`);
                    } catch (err) {
                      toast.error(err?.message || 'Could not track subscription');
                    }
                  }}
                  className={BTN_PRIMARY}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Track as Bill
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Credit Cards */}
      <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-950 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Credit Cards</h3>
          </div>
          <button type="button" onClick={() => setShowCardForm((v) => !v)} className={BTN_SUBTLE}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {showCardForm ? 'Close' : 'Add Card'}
          </button>
        </div>

        {showCardForm && (
          <form
            onSubmit={handleAddCard}
            className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-black/10 dark:border-white/10 p-3 sm:grid-cols-3"
          >
            <input
              className={INPUT_CLS}
              placeholder="Card name (e.g. HDFC Millennia)"
              required
              value={cardForm.name}
              onChange={(e) => setCardForm((f) => ({ ...f, name: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              placeholder="Last 4 digits (optional)"
              maxLength={4}
              value={cardForm.last4}
              onChange={(e) => setCardForm((f) => ({ ...f, last4: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="number"
              min="1"
              step="0.01"
              placeholder="Credit limit (₹)"
              required
              value={cardForm.credit_limit}
              onChange={(e) => setCardForm((f) => ({ ...f, credit_limit: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="number"
              min="0"
              step="0.01"
              placeholder="Current balance (₹)"
              value={cardForm.current_balance}
              onChange={(e) => setCardForm((f) => ({ ...f, current_balance: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="number"
              min="1"
              max="31"
              placeholder="Due day (1-31)"
              required
              value={cardForm.due_day}
              onChange={(e) => setCardForm((f) => ({ ...f, due_day: e.target.value }))}
            />
            <button type="submit" disabled={createCard.isPending} className={BTN_PRIMARY}>
              Save Card
            </button>
          </form>
        )}

        {cards.length === 0 ? (
          <p className="text-xs opacity-70">No credit cards tracked yet.</p>
        ) : (
          <div className="divide-y divide-black/10 dark:divide-white/10">
            {cards.map((card) => (
              <div key={card.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">
                      {card.name}
                      {card.last4 ? ` •••• ${card.last4}` : ''}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums ${utilBadgeClass(card.utilizationStatus)}`}
                    >
                      {card.utilizationStatus !== 'healthy' && (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      )}
                      {card.utilizationPct}% util
                    </span>
                    {card.due_soon && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        <CalendarClock className="h-3 w-3" aria-hidden="true" />
                        Due in {card.days_until_due}d
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className={BTN_SUBTLE}
                      onClick={async () => {
                        const raw = window.prompt(
                          `Update balance for ${card.name} (₹):`,
                          String(card.current_balance),
                        );
                        if (raw === null) return;
                        const nextBalance = Number(raw);
                        if (!Number.isFinite(nextBalance) || nextBalance < 0) {
                          toast.error('Enter a valid non-negative balance');
                          return;
                        }
                        try {
                          await updateCard.mutateAsync({
                            id: card.id,
                            current_balance: nextBalance,
                          });
                          toast.success('Balance updated');
                        } catch (err) {
                          toast.error(err?.message || 'Update failed');
                        }
                      }}
                    >
                      Update Balance
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${card.name}`}
                      onClick={async () => {
                        try {
                          await deleteCard.mutateAsync(card.id);
                          toast.success('Card removed');
                        } catch (err) {
                          toast.error(err?.message || 'Delete failed');
                        }
                      }}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                  <div
                    className={`h-full rounded-full ${utilBarClass(card.utilizationStatus)}`}
                    style={{ width: `${Math.min(100, card.utilizationPct || 0)}%` }}
                  />
                </div>
                <p className="text-xs opacity-75 tabular-nums">
                  Balance {formatInr(card.current_balance)} of {formatInr(card.credit_limit)} · Next
                  due {card.next_due_date} (day {card.due_day})
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Loan EMIs + On-Device Extra Prepayment Simulator */}
      <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-950 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Landmark className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Loan EMIs &amp; Prepayment Simulator</h3>
          </div>
          <button type="button" onClick={() => setShowEmiForm((v) => !v)} className={BTN_SUBTLE}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {showEmiForm ? 'Close' : 'Add EMI'}
          </button>
        </div>

        {showEmiForm && (
          <form
            onSubmit={handleAddEmi}
            className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-black/10 dark:border-white/10 p-3 sm:grid-cols-4"
          >
            <input
              className={INPUT_CLS}
              placeholder="Loan title (e.g. Home Loan)"
              required
              value={emiForm.title}
              onChange={(e) => setEmiForm((f) => ({ ...f, title: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="number"
              min="1"
              step="0.01"
              placeholder="Principal (₹)"
              required
              value={emiForm.principal}
              onChange={(e) => setEmiForm((f) => ({ ...f, principal: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="number"
              min="0"
              max="100"
              step="0.01"
              placeholder="Annual rate %"
              required
              value={emiForm.annual_rate_pct}
              onChange={(e) => setEmiForm((f) => ({ ...f, annual_rate_pct: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="number"
              min="1"
              max="600"
              placeholder="Tenure (months)"
              required
              value={emiForm.tenure_months}
              onChange={(e) => setEmiForm((f) => ({ ...f, tenure_months: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="number"
              min="0"
              placeholder="Paid months"
              value={emiForm.paid_months}
              onChange={(e) => setEmiForm((f) => ({ ...f, paid_months: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="number"
              min="1"
              step="0.01"
              placeholder="Monthly EMI (₹)"
              required
              value={emiForm.emi_amount}
              onChange={(e) => setEmiForm((f) => ({ ...f, emi_amount: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="number"
              min="1"
              max="31"
              placeholder="Due day (1-31)"
              value={emiForm.due_day}
              onChange={(e) => setEmiForm((f) => ({ ...f, due_day: e.target.value }))}
            />
            <button type="submit" disabled={createEmi.isPending} className={BTN_PRIMARY}>
              Save EMI
            </button>
          </form>
        )}

        {emis.length === 0 ? (
          <p className="text-xs opacity-70">No active loan EMIs tracked yet.</p>
        ) : (
          <div className="divide-y divide-black/10 dark:divide-white/10">
            {emis.map((emi) => {
              const extraVal = Number(prepayInputs[emi.id] || 0);
              const sim =
                extraVal > 0
                  ? computeEmiScheduleMetrics({
                      principal: emi.principal,
                      annualRatePct: emi.annual_rate_pct,
                      tenureMonths: emi.tenure_months,
                      paidMonths: emi.paid_months,
                      emiAmount: emi.emi_amount,
                      extraPrepayment: extraVal,
                    })
                  : null;

              return (
                <div key={emi.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{emi.title}</p>
                      <p className="text-xs opacity-75 tabular-nums">
                        {formatInr(emi.emi_amount)}/mo · {emi.paid_months}/{emi.tenure_months} paid
                        ({emi.progressPct}%) · Rem. Principal {formatInr(emi.remainingPrincipal)} ·
                        Due {emi.next_due_date}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {emi.remainingMonths > 0 && (
                        <button
                          type="button"
                          disabled={updateEmi.isPending}
                          onClick={async () => {
                            try {
                              await updateEmi.mutateAsync({
                                id: emi.id,
                                paid_months: emi.paid_months + 1,
                              });
                              toast.success(`Logged month ${emi.paid_months + 1} paid`);
                            } catch (err) {
                              toast.error(err?.message || 'Could not update EMI');
                            }
                          }}
                          className={BTN_SUBTLE}
                        >
                          +1 Paid
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Delete ${emi.title}`}
                        onClick={async () => {
                          try {
                            await deleteEmi.mutateAsync(emi.id);
                            toast.success('Loan EMI removed');
                          } catch (err) {
                            toast.error(err?.message || 'Delete failed');
                          }
                        }}
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.min(100, emi.progressPct || 0)}%` }}
                    />
                  </div>
                  {emi.remainingMonths > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                      <label htmlFor={`prepay-${emi.id}`} className="opacity-75">
                        Extra Prepay (₹):
                      </label>
                      <input
                        id={`prepay-${emi.id}`}
                        type="number"
                        min="0"
                        step="1000"
                        placeholder="e.g. 50000"
                        value={prepayInputs[emi.id] ?? ''}
                        onChange={(e) =>
                          setPrepayInputs((prev) => ({ ...prev, [emi.id]: e.target.value }))
                        }
                        className="w-32 rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-zinc-900 px-2 py-1 text-xs tabular-nums"
                      />
                      {sim && (
                        <span className="font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
                          Saves {formatInr(sim.interestSaved)} interest &amp; {sim.monthsSaved}{' '}
                          months
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Savings Goals */}
      <section className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-950 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Savings Goals</h3>
          </div>
          <button type="button" onClick={() => setShowGoalForm((v) => !v)} className={BTN_SUBTLE}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {showGoalForm ? 'Close' : 'Add Goal'}
          </button>
        </div>

        {showGoalForm && (
          <form
            onSubmit={handleAddGoal}
            className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-black/10 dark:border-white/10 p-3 sm:grid-cols-3"
          >
            <input
              className={INPUT_CLS}
              placeholder="Goal title (e.g. Emergency Fund)"
              required
              value={goalForm.title}
              onChange={(e) => setGoalForm((f) => ({ ...f, title: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="number"
              min="1"
              step="0.01"
              placeholder="Target amount (₹)"
              required
              value={goalForm.target_amount}
              onChange={(e) => setGoalForm((f) => ({ ...f, target_amount: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="number"
              min="0"
              step="0.01"
              placeholder="Saved so far (₹)"
              value={goalForm.current_amount}
              onChange={(e) => setGoalForm((f) => ({ ...f, current_amount: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="number"
              min="0"
              step="0.01"
              placeholder="Monthly contribution (₹)"
              value={goalForm.monthly_contribution}
              onChange={(e) => setGoalForm((f) => ({ ...f, monthly_contribution: e.target.value }))}
            />
            <input
              className={INPUT_CLS}
              type="date"
              value={goalForm.target_date}
              onChange={(e) => setGoalForm((f) => ({ ...f, target_date: e.target.value }))}
            />
            <button type="submit" disabled={createGoal.isPending} className={BTN_PRIMARY}>
              Save Goal
            </button>
          </form>
        )}

        {goals.length === 0 ? (
          <p className="text-xs opacity-70">No savings goals set yet.</p>
        ) : (
          <div className="divide-y divide-black/10 dark:divide-white/10">
            {goals.map((goal) => (
              <div key={goal.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">{goal.title}</p>
                    <p className="text-xs opacity-75 tabular-nums">
                      {formatInr(goal.current_amount)} / {formatInr(goal.target_amount)} (
                      {goal.progressPct}%)
                      {goal.monthsToGoal !== null
                        ? ` · ~${goal.monthsToGoal} mo at current pace`
                        : ''}
                      {goal.requiredMonthlyForTargetDate !== null
                        ? ` · Need ${formatInr(goal.requiredMonthlyForTargetDate)}/mo by ${goal.target_date}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className={BTN_SUBTLE}
                      onClick={async () => {
                        const raw = window.prompt(
                          `Add amount to "${goal.title}" (₹):`,
                          String(goal.monthly_contribution || 5000),
                        );
                        if (raw === null) return;
                        const delta = Number(raw);
                        if (!Number.isFinite(delta) || delta <= 0) {
                          toast.error('Enter a positive amount');
                          return;
                        }
                        try {
                          await updateGoal.mutateAsync({
                            id: goal.id,
                            current_amount: Number((goal.current_amount + delta).toFixed(2)),
                          });
                          toast.success('Progress added');
                        } catch (err) {
                          toast.error(err?.message || 'Update failed');
                        }
                      }}
                    >
                      + Add Savings
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${goal.title}`}
                      onClick={async () => {
                        try {
                          await deleteGoal.mutateAsync(goal.id);
                          toast.success('Savings goal removed');
                        } catch (err) {
                          toast.error(err?.message || 'Delete failed');
                        }
                      }}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${Math.min(100, goal.progressPct || 0)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
