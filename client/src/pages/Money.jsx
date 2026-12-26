import { useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  Plus,
  Repeat,
  Search,
  Settings2,
  Trash2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { BUDGET_BUCKETS, EXPENSE_CATEGORIES, monthInTz, todayInTz } from '@life-os/shared';
import {
  useBudgets,
  useCreateExpense,
  useCreateRecurringBill,
  useDeleteExpense,
  useDeleteRecurringBill,
  useExpenseSummary,
  useExpensesList,
  usePayRecurringBill,
  useRecurringBills,
  useSaveBudgets,
  useUpdateRecurringBill,
} from '../hooks/useQueries.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { EmptyState, ErrorState, MoneySkeleton } from '../components/states/States.jsx';
import {
  Button,
  Input,
  Label,
  ResponsiveSheet,
  Select,
  Switch,
} from '../components/ui/primitives.jsx';
import { EXPENSE_CATEGORY_COLORS } from '../lib/constants.js';
import { formatINR, formatMonthLabel, formatReadableDate, newUuid } from '../lib/utils.js';

const BUCKET_META = {
  fixed: {
    label: 'Fixed',
    description: 'Rent, utilities, essentials',
    accent: 'var(--text)',
  },
  non_monthly: {
    label: 'Non-Monthly',
    description: 'Annual, travel, sinking funds',
    accent: '#6D59A8',
  },
  flexible: {
    label: 'Flexible',
    description: 'Day-to-day discretionary spend',
    accent: '#2F9E74',
  },
};

const BUCKET_OPTIONS = BUDGET_BUCKETS.map((b) => ({
  value: b,
  label: BUCKET_META[b].label,
}));

export default function Money() {
  const today = todayInTz(new Date(), 'Asia/Kolkata');
  const [month, setMonth] = useState(() => monthInTz(new Date(), 'Asia/Kolkata'));
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [addOpen, setAddOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [billsOpen, setBillsOpen] = useState(false);

  const [draftId, setDraftId] = useState(newUuid);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [spentOn, setSpentOn] = useState(today);
  const [fieldErrors, setFieldErrors] = useState({});

  const [budgetDraft, setBudgetDraft] = useState({});
  const [bucketDraft, setBucketDraft] = useState({});

  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billCategory, setBillCategory] = useState('Bills');
  const [billDueDay, setBillDueDay] = useState('1');
  const [billErrors, setBillErrors] = useState({});
  const payIntentIdsRef = useRef({});

  const expensesQuery = useExpensesList({ month, q: debouncedSearch });
  const summaryQuery = useExpenseSummary(month);
  const budgetsQuery = useBudgets();
  const recurringBillsQuery = useRecurringBills();

  const createExpense = useCreateExpense();
  const deleteExpense = useDeleteExpense();
  const saveBudgets = useSaveBudgets();
  const createBill = useCreateRecurringBill();
  const updateBill = useUpdateRecurringBill();
  const deleteBill = useDeleteRecurringBill();
  const payBill = usePayRecurringBill();

  const expenses = useMemo(() => {
    const pages = expensesQuery.data?.pages || [];
    return pages.flatMap((p) => p.expenses);
  }, [expensesQuery.data]);

  const budgetMap = useMemo(() => {
    const map = new Map();
    for (const b of budgetsQuery.data?.budgets || []) {
      map.set(b.category, b.monthly_limit);
    }
    return map;
  }, [budgetsQuery.data]);

  const savedBuckets = useMemo(() => budgetsQuery.data?.buckets || {}, [budgetsQuery.data]);

  function openAddForm() {
    setDraftId(newUuid());
    setTitle('');
    setAmount('');
    setCategory('Food');
    setSpentOn(today);
    setFieldErrors({});
    setAddOpen(true);
  }

  function openBudgetEditor() {
    const nextLimits = {};
    const nextBuckets = {};
    for (const cat of EXPENSE_CATEGORIES) {
      const limit = budgetMap.get(cat);
      nextLimits[cat] = limit !== undefined ? String(limit) : '';
      nextBuckets[cat] = savedBuckets[cat] || 'flexible';
    }
    setBudgetDraft(nextLimits);
    setBucketDraft(nextBuckets);
    setBudgetOpen(true);
  }

  function openBillsManager() {
    setBillTitle('');
    setBillAmount('');
    setBillCategory('Bills');
    setBillDueDay('1');
    setBillErrors({});
    setBillsOpen(true);
  }

  async function handleAddExpense(event) {
    event.preventDefault();
    setFieldErrors({});
    try {
      await createExpense.mutateAsync({
        id: draftId,
        title: title.trim(),
        amount,
        category,
        spent_on: spentOn,
      });
      setAddOpen(false);
      toast.success('Expense added');
    } catch (err) {
      if (err.errors) {
        setFieldErrors(err.errors);
      } else {
        toast.error(err.message || 'Could not save expense');
      }
    }
  }

  async function handleSaveBudgets(event) {
    event.preventDefault();
    const payload = [];
    for (const cat of EXPENSE_CATEGORIES) {
      const rawLimit = budgetDraft[cat];
      const hasLimit = rawLimit !== '' && rawLimit !== undefined;
      const existingBucket = savedBuckets[cat];
      const nextBucket = bucketDraft[cat] || 'flexible';
      const bucketChanged = nextBucket !== (existingBucket || 'flexible');
      if (hasLimit || bucketChanged || existingBucket !== undefined) {
        payload.push({
          category: cat,
          monthly_limit: hasLimit ? rawLimit : 0,
          bucket: nextBucket,
        });
      }
    }
    if (payload.length === 0) {
      setBudgetOpen(false);
      return;
    }
    try {
      await saveBudgets.mutateAsync(payload);
      setBudgetOpen(false);
      toast.success('Budgets updated');
    } catch (err) {
      toast.error(err.message || 'Could not save budgets');
    }
  }

  async function handleCreateBill(event) {
    event.preventDefault();
    setBillErrors({});
    try {
      await createBill.mutateAsync({
        title: billTitle.trim(),
        amount: billAmount,
        category: billCategory,
        due_day: billDueDay,
      });
      setBillTitle('');
      setBillAmount('');
      setBillDueDay('1');
      toast.success('Recurring bill added');
    } catch (err) {
      if (err.errors) {
        setBillErrors(err.errors);
      } else {
        toast.error(err.message || 'Could not add recurring bill');
      }
    }
  }

  async function handleMarkBillPaid(bill) {
    if (!payIntentIdsRef.current[bill.id]) {
      payIntentIdsRef.current[bill.id] = newUuid();
    }
    try {
      await payBill.mutateAsync({
        id: bill.id,
        expense_id: payIntentIdsRef.current[bill.id],
        spent_on: today,
      });
      delete payIntentIdsRef.current[bill.id];
      toast.success(`Logged "${bill.title}" as paid`);
    } catch (err) {
      toast.error(err.message || 'Could not mark bill paid');
    }
  }

  if (expensesQuery.isLoading || summaryQuery.isLoading) return <MoneySkeleton />;
  if (expensesQuery.isError || summaryQuery.isError) {
    return (
      <ErrorState
        message="Could not load money data."
        onRetry={() => {
          expensesQuery.refetch();
          summaryQuery.refetch();
        }}
      />
    );
  }

  const summary = summaryQuery.data || {
    total: 0,
    byCategory: [],
    byBucket: {
      fixed: { spent: 0, budget: 0, remaining: 0 },
      non_monthly: { spent: 0, budget: 0, remaining: 0 },
      flexible: { spent: 0, budget: 0, remaining: 0 },
    },
    safeToSpend: 0,
  };
  const byBucket = summary.byBucket || {};
  const flexBucket = byBucket.flexible || { spent: 0, budget: 0, remaining: 0 };
  const safeToSpend = summary.safeToSpend ?? flexBucket.remaining ?? 0;
  const flexGaugePct =
    flexBucket.budget > 0
      ? Math.max(0, Math.min(100, (flexBucket.spent / flexBucket.budget) * 100))
      : 0;
  const flexOver = flexBucket.budget > 0 && safeToSpend < 0;

  const bills = recurringBillsQuery.data?.bills || [];
  const upcomingBills = recurringBillsQuery.data?.upcoming || [];

  const maxBar = Math.max(
    1,
    ...summary.byCategory.map((c) => Math.max(c.total, budgetMap.get(c.category) || 0)),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Money</h1>
          <p className="text-sm text-[var(--text-muted)]">
            {formatMonthLabel(month)} · accurate to the paisa
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={openBillsManager}>
            <Repeat className="h-4 w-4" aria-hidden="true" />
            Recurring bills
          </Button>
          <Button variant="outline" onClick={openBudgetEditor}>
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            Budgets
          </Button>
          <Button onClick={openAddForm}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add expense
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Label htmlFor="money-month" className="mb-0 text-sm text-[var(--text-muted)]">
            Month
          </Label>
          <Input
            id="money-month"
            name="month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-44"
          />
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <Input
            id="money-search"
            name="expenseSearch"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expenses…"
            aria-label="Search expenses"
            className="pl-9"
          />
        </div>
      </div>

      {/* 3-Bucket Flex Money + Safe to Spend gauge */}
      <section aria-label="3-Bucket Flex Money" className="grid gap-4 lg:grid-cols-4">
        <div className="flat-panel rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-[var(--text-muted)]">Safe to Spend</p>
            <span
              className={
                flexOver
                  ? 'rounded-full bg-[#D6455D]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--rose-text)]'
                  : 'rounded-full bg-[#2F9E74]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--leaf-text)]'
              }
            >
              Flexible left
            </span>
          </div>
          <p
            data-testid="safe-to-spend"
            className={
              flexOver
                ? 'mt-2 font-display text-3xl font-bold tabular-nums text-[var(--rose-text)]'
                : 'mt-2 font-display text-3xl font-bold tabular-nums text-[var(--text)]'
            }
          >
            {formatINR(safeToSpend)}
          </p>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{
                width: `${flexGaugePct}%`,
                backgroundColor: flexOver ? '#D6455D' : '#2F9E74',
              }}
            />
          </div>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            {flexBucket.budget > 0
              ? `${formatINR(flexBucket.spent)} of ${formatINR(flexBucket.budget)} flexible budget`
              : 'Set Flexible category budgets to calibrate.'}
          </p>
        </div>

        {BUDGET_BUCKETS.map((bucketKey) => {
          const meta = BUCKET_META[bucketKey];
          const data = byBucket[bucketKey] || { spent: 0, budget: 0, remaining: 0 };
          const over = data.budget > 0 && data.spent > data.budget;
          return (
            <div key={bucketKey} className="flat-panel rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[var(--text)]">
                  {meta.label}
                </h2>
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: over ? '#D6455D' : meta.accent }}
                  aria-hidden="true"
                />
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{meta.description}</p>
              <p className="mt-3 font-display text-2xl font-bold tabular-nums">
                {formatINR(data.spent)}
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-[var(--text-muted)]">
                <span>Budget: {formatINR(data.budget)}</span>
                <span
                  className={
                    over
                      ? 'font-semibold tabular-nums text-[var(--rose-text)]'
                      : 'font-semibold tabular-nums text-[var(--text)]'
                  }
                >
                  Left: {formatINR(data.remaining)}
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Upcoming bills (next 3 days) */}
      <section aria-label="Upcoming bills" className="flat-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-semibold">Upcoming bills (next 3 days)</h2>
              <p className="text-xs text-[var(--text-muted)]">
                1-tap Mark Paid logs the expense and clears this month’s reminder.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={openBillsManager}>
            Manage bills
          </Button>
        </div>

        {recurringBillsQuery.isLoading ? (
          <p className="mt-3 text-sm text-[var(--text-muted)]">Checking upcoming bills…</p>
        ) : recurringBillsQuery.isError ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface-muted)] p-3">
            <p className="text-sm text-[var(--rose-text)]">Could not load recurring bills.</p>
            <Button variant="outline" size="sm" onClick={() => recurringBillsQuery.refetch()}>
              Retry
            </Button>
          </div>
        ) : upcomingBills.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--text-muted)]">
            {bills.length === 0
              ? 'No recurring bills set up yet.'
              : 'No unpaid recurring bills due in the next 3 days.'}
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {upcomingBills.map((bill) => (
              <li
                key={bill.id}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--text)]">{bill.title}</p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {bill.category} · {formatINR(bill.amount)} ·{' '}
                    {bill.days_until_due === 0
                      ? 'Due today'
                      : `Due in ${bill.days_until_due} day${bill.days_until_due === 1 ? '' : 's'} (${formatReadableDate(bill.next_due_date)})`}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="leaf"
                  disabled={payBill.isPending}
                  onClick={() => handleMarkBillPaid(bill)}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Mark Paid
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Total + category bars */}
      <div className="grid gap-5 md:grid-cols-3">
        <section className="flat-panel rounded-2xl p-5">
          <p className="text-sm font-medium text-[var(--text-muted)]">Month total</p>
          <p
            className="mt-2 font-display text-4xl font-bold tabular-nums"
            data-testid="money-total"
          >
            {formatINR(summary.total)}
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            Across all {summary.byCategory.reduce((acc, c) => acc + c.count, 0)} entries in{' '}
            {formatMonthLabel(month)}.
          </p>
        </section>

        <section className="flat-panel rounded-2xl p-5 md:col-span-2">
          <h2 className="mb-3 font-display text-lg font-semibold">By category</h2>
          {summary.byCategory.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No spending in this month yet.</p>
          ) : (
            <div className="space-y-3">
              {summary.byCategory.map((item) => {
                const limit = budgetMap.get(item.category);
                const over = limit > 0 && item.total > limit;
                const widthPct = Math.min(100, (item.total / maxBar) * 100);
                const bucketLabel = BUCKET_META[savedBuckets[item.category] || 'flexible']?.label;
                return (
                  <div key={item.category}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="font-medium text-[var(--text)]">
                        {item.category}{' '}
                        <span className="text-xs text-[var(--text-muted)]">
                          ({item.count} · {bucketLabel})
                        </span>
                        {over && (
                          <span className="ml-2 rounded-full bg-[#D6455D] px-2 py-0.5 text-[11px] font-semibold text-white">
                            Over budget
                          </span>
                        )}
                      </span>
                      <span
                        className={
                          over
                            ? 'font-semibold tabular-nums text-[var(--rose-text)]'
                            : 'font-semibold tabular-nums text-[var(--text)]'
                        }
                      >
                        {formatINR(item.total)}
                        {limit > 0 && (
                          <span className="font-normal text-[var(--text-muted)]">
                            {' '}
                            / {formatINR(limit)}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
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
        </section>
      </div>

      {/* Expense list */}
      {expenses.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title={debouncedSearch ? 'No matching expenses' : 'No expenses logged'}
          description={
            debouncedSearch
              ? 'Clear the search box or switch months.'
              : 'Add your first expense for this month to see category bars.'
          }
          actionLabel="Add expense"
          onAction={openAddForm}
        />
      ) : (
        <div className="flat-panel divide-y divide-[var(--border)] rounded-2xl">
          {expenses.map((expense) => (
            <div key={expense.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[var(--text)]">{expense.title}</p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {expense.category} · {formatReadableDate(expense.spent_on)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold tabular-nums text-sm">
                  {formatINR(expense.amount)}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete "${expense.title}"`}
                  onClick={() =>
                    deleteExpense.mutate(expense.id, {
                      onError: (err) => toast.error(err.message || 'Could not delete expense'),
                    })
                  }
                >
                  <Trash2 className="h-4 w-4 text-[var(--text-muted)]" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {expensesQuery.hasNextPage && (
        <div className="flex justify-center">
          <Button
            variant="outline"
            onClick={() => expensesQuery.fetchNextPage()}
            disabled={expensesQuery.isFetchingNextPage}
          >
            {expensesQuery.isFetchingNextPage ? 'Loading…' : 'Load more'}
          </Button>
        </div>
      )}

      {/* Add expense sheet */}
      <ResponsiveSheet open={addOpen} onOpenChange={setAddOpen} title="Add expense">
        <form onSubmit={handleAddExpense} className="space-y-4" noValidate>
          <div>
            <Label htmlFor="exp-title">Title</Label>
            <Input
              id="exp-title"
              name="expenseTitle"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Filter coffee & breakfast"
              required
            />
            {fieldErrors.title && (
              <p className="mt-1 text-xs text-[var(--rose-text)]">{fieldErrors.title}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="exp-amount">Amount (₹)</Label>
              <Input
                id="exp-amount"
                name="expenseAmount"
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
              {fieldErrors.amount && (
                <p className="mt-1 text-xs text-[var(--rose-text)]">{fieldErrors.amount}</p>
              )}
            </div>
            <div>
              <Label>Category</Label>
              <Select
                value={category}
                onValueChange={setCategory}
                aria-label="Expense category"
                options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="exp-date">Date</Label>
            <Input
              id="exp-date"
              name="expenseDate"
              type="date"
              max={today}
              value={spentOn}
              onChange={(e) => setSpentOn(e.target.value)}
              required
            />
            {fieldErrors.spent_on && (
              <p className="mt-1 text-xs text-[var(--rose-text)]">{fieldErrors.spent_on}</p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createExpense.isPending}>
              {createExpense.isPending ? 'Saving…' : 'Save expense'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Budget & Bucket editor sheet */}
      <ResponsiveSheet
        open={budgetOpen}
        onOpenChange={setBudgetOpen}
        title="Monthly budgets & buckets"
        description="Assign each category to Fixed, Non-Monthly, or Flexible and set monthly limits."
      >
        <form onSubmit={handleSaveBudgets} className="space-y-3">
          {EXPENSE_CATEGORIES.map((cat) => (
            <div key={cat} className="grid grid-cols-[5.5rem_1fr_7.5rem] items-center gap-2">
              <Label htmlFor={`budget-${cat}`} className="mb-0 text-sm">
                {cat}
              </Label>
              <Input
                id={`budget-${cat}`}
                name={`budget-${cat}`}
                type="number"
                step="0.01"
                min="0"
                placeholder="0"
                value={budgetDraft[cat] ?? ''}
                onChange={(e) => setBudgetDraft((prev) => ({ ...prev, [cat]: e.target.value }))}
              />
              <Select
                value={bucketDraft[cat] || 'flexible'}
                onValueChange={(val) => setBucketDraft((prev) => ({ ...prev, [cat]: val }))}
                aria-label={`${cat} bucket`}
                options={BUCKET_OPTIONS}
              />
            </div>
          ))}
          <div className="flex justify-end gap-2 pt-3">
            <Button variant="outline" onClick={() => setBudgetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveBudgets.isPending}>
              {saveBudgets.isPending ? 'Saving…' : 'Save budgets'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Recurring bills management sheet */}
      <ResponsiveSheet
        open={billsOpen}
        onOpenChange={setBillsOpen}
        title="Recurring bills"
        description="Add monthly bills to get a 3-day reminder and 1-tap Mark Paid."
      >
        <div className="space-y-5">
          <form onSubmit={handleCreateBill} className="space-y-3" noValidate>
            <div>
              <Label htmlFor="bill-title">Bill title</Label>
              <Input
                id="bill-title"
                name="billTitle"
                value={billTitle}
                onChange={(e) => setBillTitle(e.target.value)}
                placeholder="e.g. Broadband internet"
                maxLength={160}
                required
              />
              {billErrors.title && (
                <p className="mt-1 text-xs text-[var(--rose-text)]">{billErrors.title}</p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label htmlFor="bill-amount">Amount (₹)</Label>
                <Input
                  id="bill-amount"
                  name="billAmount"
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="999"
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  required
                />
                {billErrors.amount && (
                  <p className="mt-1 text-xs text-[var(--rose-text)]">{billErrors.amount}</p>
                )}
              </div>
              <div>
                <Label>Category</Label>
                <Select
                  value={billCategory}
                  onValueChange={setBillCategory}
                  aria-label="Bill category"
                  options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))}
                />
              </div>
              <div>
                <Label htmlFor="bill-due-day">Due day</Label>
                <Input
                  id="bill-due-day"
                  name="billDueDay"
                  type="number"
                  min="1"
                  max="31"
                  value={billDueDay}
                  onChange={(e) => setBillDueDay(e.target.value)}
                  required
                />
                {billErrors.due_day && (
                  <p className="mt-1 text-xs text-[var(--rose-text)]">{billErrors.due_day}</p>
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={createBill.isPending}>
                {createBill.isPending ? 'Adding…' : 'Add bill'}
              </Button>
            </div>
          </form>

          {bills.length > 0 && (
            <div className="space-y-2 border-t border-[var(--border)] pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Your recurring bills
              </p>
              <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {bills.map((bill) => (
                  <li
                    key={bill.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[var(--text)]">
                        {bill.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {formatINR(bill.amount)} · {bill.category} · Day {bill.due_day}
                        {bill.paid_this_cycle ? ' · Paid this month' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Switch
                        checked={bill.is_active}
                        aria-label={`Toggle active for "${bill.title}"`}
                        onCheckedChange={(checked) =>
                          updateBill.mutate(
                            { id: bill.id, is_active: checked },
                            {
                              onError: (err) =>
                                toast.error(err.message || 'Could not update recurring bill'),
                            },
                          )
                        }
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete bill "${bill.title}"`}
                        disabled={deleteBill.isPending}
                        onClick={() =>
                          deleteBill.mutate(bill.id, {
                            onError: (err) =>
                              toast.error(err.message || 'Could not delete recurring bill'),
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4 text-[var(--text-muted)]" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </ResponsiveSheet>
    </div>
  );
}
