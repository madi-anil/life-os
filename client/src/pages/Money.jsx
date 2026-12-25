import { useMemo, useState } from 'react';
import { Plus, Search, Settings2, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { EXPENSE_CATEGORIES, monthInTz, todayInTz } from '@life-os/shared';
import {
  useBudgets,
  useCreateExpense,
  useDeleteExpense,
  useExpenseSummary,
  useExpensesList,
  useSaveBudgets,
} from '../hooks/useQueries.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { EmptyState, ErrorState, MoneySkeleton } from '../components/states/States.jsx';
import { Button, Input, Label, ResponsiveSheet, Select } from '../components/ui/primitives.jsx';
import { EXPENSE_CATEGORY_COLORS } from '../lib/constants.js';
import { formatINR, formatMonthLabel, formatReadableDate, newUuid } from '../lib/utils.js';

export default function Money() {
  const today = todayInTz(new Date(), 'Asia/Kolkata');
  const [month, setMonth] = useState(() => monthInTz(new Date(), 'Asia/Kolkata'));
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [addOpen, setAddOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);

  const [draftId, setDraftId] = useState(newUuid);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [spentOn, setSpentOn] = useState(today);
  const [fieldErrors, setFieldErrors] = useState({});

  const [budgetDraft, setBudgetDraft] = useState({});

  const expensesQuery = useExpensesList({ month, q: debouncedSearch });
  const summaryQuery = useExpenseSummary(month);
  const budgetsQuery = useBudgets();

  const createExpense = useCreateExpense();
  const deleteExpense = useDeleteExpense();
  const saveBudgets = useSaveBudgets();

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
    const next = {};
    for (const cat of EXPENSE_CATEGORIES) {
      next[cat] = budgetMap.get(cat) ?? '';
    }
    setBudgetDraft(next);
    setBudgetOpen(true);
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
    const payload = EXPENSE_CATEGORIES.filter(
      (cat) => budgetDraft[cat] !== '' && budgetDraft[cat] !== undefined,
    ).map((cat) => ({
      category: cat,
      monthly_limit: budgetDraft[cat],
    }));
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

  const summary = summaryQuery.data || { total: 0, byCategory: [] };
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
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expenses…"
            aria-label="Search expenses"
            className="pl-9"
          />
        </div>
      </div>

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
                return (
                  <div key={item.category}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="font-medium text-[var(--text)]">
                        {item.category}{' '}
                        <span className="text-xs text-[var(--text-muted)]">({item.count})</span>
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
                            : EXPENSE_CATEGORY_COLORS[item.category] || '#14213D',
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

      {/* Budget editor sheet */}
      <ResponsiveSheet
        open={budgetOpen}
        onOpenChange={setBudgetOpen}
        title="Monthly budgets"
        description="Set a monthly limit per category. Categories above their limit highlight in rose."
      >
        <form onSubmit={handleSaveBudgets} className="space-y-3">
          {EXPENSE_CATEGORIES.map((cat) => (
            <div key={cat} className="flex items-center justify-between gap-3">
              <Label htmlFor={`budget-${cat}`} className="mb-0 w-28">
                {cat}
              </Label>
              <Input
                id={`budget-${cat}`}
                type="number"
                step="0.01"
                min="0"
                placeholder="No limit"
                value={budgetDraft[cat] ?? ''}
                onChange={(e) => setBudgetDraft((prev) => ({ ...prev, [cat]: e.target.value }))}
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
    </div>
  );
}
