import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  CalendarClock,
  Check,
  CheckCircle2,
  CircleDashed,
  Flame,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Settings2,
  Sparkles,
  Tag,
  Target,
  Trash2,
  TrendingUp,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BUDGET_BUCKETS,
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  monthInTz,
  todayInTz,
} from '@life-os/shared';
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../components/ui/primitives.jsx';
import { AiPromptBridgeModal } from '../components/ai/AiPromptBridgeModal.jsx';
import AskMoneyCard from '../components/money/AskMoneyCard.jsx';
import IndiaCalculatorsPanel from '../components/money/IndiaCalculatorsPanel.jsx';
import PlanHubTab from '../components/money/PlanHubTab.jsx';
import SmartCaptureBar from '../components/money/SmartCaptureBar.jsx';
import SplitMoneyTab from '../components/money/SplitMoneyTab.jsx';
import StatementImportSheet from '../components/money/StatementImportSheet.jsx';
import WeeklyMoneyWrapped from '../components/money/WeeklyMoneyWrapped.jsx';
import { EXPENSE_CATEGORY_COLORS } from '../lib/constants.js';
import { formatINR, formatMonthLabel, formatReadableDate, newUuid } from '../lib/utils.js';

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

const HEALTH_META = {
  healthy: {
    label: 'Under budget',
    stroke: '#2F9E74',
    pillClass: 'bg-[#2F9E74]/15 text-[var(--leaf-text)]',
    glow: 'rgba(47, 158, 116, 0.24)',
    Icon: CheckCircle2,
  },
  near: {
    label: 'Near limit',
    stroke: '#F2A61D',
    pillClass: 'bg-[#F2A61D]/18 text-[#925E04] dark:text-[#FFD27D]',
    glow: 'rgba(242, 166, 29, 0.26)',
    Icon: AlertTriangle,
  },
  over: {
    label: 'Over budget',
    stroke: '#D6455D',
    pillClass: 'bg-[#D6455D]/15 text-[var(--rose-text)]',
    glow: 'rgba(214, 69, 93, 0.28)',
    Icon: AlertCircle,
  },
  neutral: {
    label: 'No budget set',
    stroke: 'var(--text-muted)',
    pillClass: 'bg-[var(--surface-muted)] text-[var(--text-muted)]',
    glow: null,
    Icon: CircleDashed,
  },
};

function budgetHealthStatus(spent, budget) {
  const numBudget = Number(budget) || 0;
  if (numBudget <= 0) return 'neutral';
  const pct = (Number(spent || 0) / numBudget) * 100;
  if (pct < 80) return 'healthy';
  if (pct <= 100) return 'near';
  return 'over';
}

function edgeGlowStyle(glow) {
  if (!glow) return undefined;
  return {
    boxShadow: `inset 0 1px 0 var(--glass-highlight), var(--glass-shadow), 0 0 22px -10px ${glow}`,
  };
}

function UtilizationRing({ spent, budget, stroke }) {
  const numBudget = Number(budget) || 0;
  const rawPct = numBudget > 0 ? (Number(spent || 0) / numBudget) * 100 : 0;
  const clampedPct = Math.max(0, Math.min(100, rawPct));
  const radius = 19;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedPct / 100);

  return (
    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
      <svg className="h-12 w-12" viewBox="0 0 48 48" aria-hidden="true">
        <circle
          cx="24"
          cy="24"
          r={radius}
          fill="none"
          stroke="var(--surface-muted)"
          strokeWidth="4"
        />
        <circle
          cx="24"
          cy="24"
          r={radius}
          fill="none"
          stroke={stroke}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-500 ease-out"
          style={{ transform: 'rotate(-90deg)', transformOrigin: '50% 50%' }}
        />
      </svg>
      <span className="absolute text-[10px] font-bold tabular-nums text-[var(--text)]">
        {numBudget > 0 ? `${Math.round(rawPct)}%` : '—'}
      </span>
    </div>
  );
}

export default function Money() {
  const today = todayInTz(new Date(), 'Asia/Kolkata');
  const [activeTab, setActiveTab] = useState('ledger');
  const [month, setMonth] = useState(() => monthInTz(new Date(), 'Asia/Kolkata'));
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [tagFilter, setTagFilter] = useState('');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('');
  const [entryTypeFilter, setEntryTypeFilter] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [billsOpen, setBillsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);

  const [draftId, setDraftId] = useState(newUuid);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [spentOn, setSpentOn] = useState(today);
  const [fieldErrors, setFieldErrors] = useState({});

  const [budgetDraft, setBudgetDraft] = useState({});
  const [bucketDraft, setBucketDraft] = useState({});
  const [weeklyCapDraft, setWeeklyCapDraft] = useState({});
  const [rolloverDraft, setRolloverDraft] = useState({});

  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billCategory, setBillCategory] = useState('Bills');
  const [billDueDay, setBillDueDay] = useState('1');
  const [billErrors, setBillErrors] = useState({});
  const payIntentIdsRef = useRef({});

  const expensesQuery = useExpensesList({
    month,
    q: debouncedSearch,
    tag: tagFilter,
    payment_method: paymentMethodFilter,
    entry_type: entryTypeFilter,
  });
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

  const budgetDetailsMap = useMemo(() => {
    const map = new Map();
    const details = budgetsQuery.data?.budgetDetails;
    if (Array.isArray(details)) {
      for (const detail of details) {
        if (detail && detail.category) {
          map.set(detail.category, detail);
        }
      }
    } else if (details && typeof details === 'object') {
      for (const [cat, detail] of Object.entries(details)) {
        if (detail && typeof detail === 'object') {
          map.set(cat, detail);
        }
      }
    }
    for (const b of budgetsQuery.data?.budgets || []) {
      const existing = map.get(b.category) || {};
      map.set(b.category, {
        ...existing,
        monthly_limit: b.monthly_limit ?? existing.monthly_limit,
        bucket: b.bucket ?? existing.bucket,
        weekly_cap: b.weekly_cap !== undefined ? b.weekly_cap : existing.weekly_cap,
        rollover_enabled:
          b.rollover_enabled !== undefined ? b.rollover_enabled : existing.rollover_enabled,
      });
    }
    return map;
  }, [budgetsQuery.data]);

  const totalBudget = useMemo(() => {
    let sum = 0;
    for (const limit of budgetMap.values()) {
      const n = Number(limit) || 0;
      if (n > 0) sum += n;
    }
    return sum;
  }, [budgetMap]);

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
    const nextWeeklyCaps = {};
    const nextRollovers = {};
    for (const cat of EXPENSE_CATEGORIES) {
      const limit = budgetMap.get(cat);
      const detail = budgetDetailsMap.get(cat);
      nextLimits[cat] = limit !== undefined ? String(limit) : '';
      nextBuckets[cat] = savedBuckets[cat] || detail?.bucket || 'flexible';
      nextWeeklyCaps[cat] =
        detail?.weekly_cap !== null &&
        detail?.weekly_cap !== undefined &&
        Number(detail.weekly_cap) > 0
          ? String(detail.weekly_cap)
          : '';
      nextRollovers[cat] = Boolean(detail?.rollover_enabled);
    }
    setBudgetDraft(nextLimits);
    setBucketDraft(nextBuckets);
    setWeeklyCapDraft(nextWeeklyCaps);
    setRolloverDraft(nextRollovers);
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
      const existingDetail = budgetDetailsMap.get(cat);
      const nextBucket = bucketDraft[cat] || 'flexible';
      const bucketChanged = nextBucket !== (existingBucket || 'flexible');

      const rawWeeklyCap = weeklyCapDraft[cat];
      const hasWeeklyCap =
        rawWeeklyCap !== '' && rawWeeklyCap !== undefined && Number(rawWeeklyCap) > 0;
      const nextWeeklyCap = hasWeeklyCap ? Number(rawWeeklyCap) : null;
      const existingWeeklyCap =
        existingDetail?.weekly_cap !== null &&
        existingDetail?.weekly_cap !== undefined &&
        Number(existingDetail.weekly_cap) > 0
          ? Number(existingDetail.weekly_cap)
          : null;
      const weeklyCapChanged = nextWeeklyCap !== existingWeeklyCap;

      const nextRollover = Boolean(rolloverDraft[cat]);
      const rolloverChanged = nextRollover !== Boolean(existingDetail?.rollover_enabled);

      if (
        hasLimit ||
        hasWeeklyCap ||
        nextRollover ||
        bucketChanged ||
        weeklyCapChanged ||
        rolloverChanged ||
        existingBucket !== undefined ||
        existingDetail !== undefined
      ) {
        payload.push({
          category: cat,
          monthly_limit: hasLimit ? rawLimit : 0,
          bucket: nextBucket,
          weekly_cap: nextWeeklyCap,
          rollover_enabled: nextRollover,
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

  if (activeTab === 'ledger' && (expensesQuery.isLoading || summaryQuery.isLoading)) {
    return <MoneySkeleton />;
  }
  if (activeTab === 'ledger' && (expensesQuery.isError || summaryQuery.isError)) {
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
    incomeTotal: 0,
    netCashflow: 0,
    byCategory: [],
    byTag: [],
    byPaymentMethod: [],
    weeklySpent: 0,
    weeklyCap: 0,
    rolloverCarryIn: 0,
    pace: { dailySafeToSpend: 0, projectedMonthEndBurn: 0 },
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
  const pace = summary.pace || {};
  const dailySafeToSpend = Number(pace.dailySafeToSpend ?? 0);
  const projectedMonthEndBurn = Number(pace.projectedMonthEndBurn ?? 0);
  const incomeTotal = Number(summary.incomeTotal ?? 0);
  const netCashflow = Number(summary.netCashflow ?? incomeTotal - Number(summary.total ?? 0));
  const weeklySpent = Number(summary.weeklySpent ?? 0);
  const weeklyCap = Number(summary.weeklyCap ?? 0);
  const weeklyPct = weeklyCap > 0 ? Math.max(0, Math.min(100, (weeklySpent / weeklyCap) * 100)) : 0;
  const weeklyOver = weeklyCap > 0 && weeklySpent > weeklyCap;
  const rolloverCarryIn = Number(summary.rolloverCarryIn ?? 0);
  const byTag = Array.isArray(summary.byTag) ? summary.byTag : [];
  const byPaymentMethod = Array.isArray(summary.byPaymentMethod) ? summary.byPaymentMethod : [];
  const hasActiveFilters = Boolean(
    debouncedSearch || tagFilter || paymentMethodFilter || entryTypeFilter,
  );

  function clearAllFilters() {
    setSearch('');
    setTagFilter('');
    setPaymentMethodFilter('');
    setEntryTypeFilter('');
  }
  const flexGaugePct =
    flexBucket.budget > 0
      ? Math.max(0, Math.min(100, (flexBucket.spent / flexBucket.budget) * 100))
      : 0;
  const flexOver = flexBucket.budget > 0 && safeToSpend < 0;
  const flexStatus = budgetHealthStatus(flexBucket.spent, flexBucket.budget);
  const flexMeta = HEALTH_META[flexStatus];
  const FlexIcon = flexMeta.Icon;

  const totalStatus = budgetHealthStatus(summary.total, totalBudget);
  const totalMeta = HEALTH_META[totalStatus];
  const TotalIcon = totalMeta.Icon;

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
            {activeTab === 'calculators'
              ? 'On-device India tax & deposit estimators'
              : activeTab === 'splits'
                ? 'Private group splits & direct UPI QR settlements'
                : `${formatMonthLabel(month)} · accurate to the paisa`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setPromptOpen(true)}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            AI Prompt
          </Button>
          {activeTab === 'ledger' && (
            <>
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <Upload className="h-4 w-4" aria-hidden="true" />
                Import
              </Button>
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
            </>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList aria-label="Money views">
          <TabsTrigger value="ledger">
            <Wallet className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Ledger
          </TabsTrigger>
          <TabsTrigger value="splits">
            <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
            SplitMoney
          </TabsTrigger>
          <TabsTrigger value="calculators">
            <Calculator className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Tax &amp; FD/RD
          </TabsTrigger>
          <TabsTrigger value="plan">
            <Target className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Plan Hub
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ledger" className="space-y-6">
          <SmartCaptureBar defaultDate={today} />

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
            <div className="frosted-card rounded-2xl p-5" style={edgeGlowStyle(flexMeta.glow)}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-[var(--text-muted)]">Safe to Spend</p>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${flexMeta.pillClass}`}
                >
                  <FlexIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{flexBucket.budget > 0 ? flexMeta.label : 'Flexible left'}</span>
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <p
                  data-testid="safe-to-spend"
                  className={
                    flexOver
                      ? 'font-display text-3xl font-bold tabular-nums text-[var(--rose-text)]'
                      : 'font-display text-3xl font-bold tabular-nums text-[var(--text)]'
                  }
                >
                  {formatINR(safeToSpend)}
                </p>
                <UtilizationRing
                  spent={flexBucket.spent}
                  budget={flexBucket.budget}
                  stroke={flexMeta.stroke}
                />
              </div>
              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${flexGaugePct}%`,
                    backgroundColor: flexOver ? '#D6455D' : flexMeta.stroke,
                  }}
                />
              </div>
              <p className="mt-2 text-xs tabular-nums text-[var(--text-muted)]">
                {flexBucket.budget > 0
                  ? `${formatINR(flexBucket.spent)} of ${formatINR(flexBucket.budget)} flexible budget`
                  : 'Set Flexible category budgets to calibrate.'}
              </p>
            </div>

            {BUDGET_BUCKETS.map((bucketKey) => {
              const meta = BUCKET_META[bucketKey];
              const data = byBucket[bucketKey] || { spent: 0, budget: 0, remaining: 0 };
              const status = budgetHealthStatus(data.spent, data.budget);
              const healthMeta = HEALTH_META[status];
              const HealthIcon = healthMeta.Icon;
              const over = status === 'over';
              const barPct =
                data.budget > 0 ? Math.max(0, Math.min(100, (data.spent / data.budget) * 100)) : 0;
              return (
                <div
                  key={bucketKey}
                  className="frosted-card rounded-2xl p-5"
                  style={edgeGlowStyle(healthMeta.glow)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-[var(--text)]">
                      {meta.label}
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${healthMeta.pillClass}`}
                    >
                      <HealthIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{healthMeta.label}</span>
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">{meta.description}</p>
                  <p className="mt-3 font-display text-2xl font-bold tabular-nums">
                    {formatINR(data.spent)}
                  </p>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div
                      className="h-full rounded-full transition-all duration-500 ease-out"
                      style={{
                        width: `${barPct}%`,
                        backgroundColor: over
                          ? '#D6455D'
                          : data.budget > 0
                            ? healthMeta.stroke
                            : meta.accent,
                      }}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs tabular-nums text-[var(--text-muted)]">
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

          {/* Forward-looking pace & cashflow strip */}
          <section
            aria-label="Pace and cashflow"
            data-testid="pace-cashflow-strip"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="frosted-card rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--text-muted)]">Daily Safe-to-Spend</p>
                {rolloverCarryIn > 0 && (
                  <span
                    data-testid="rollover-carry-badge"
                    className="inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/14 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--leaf-text)]"
                  >
                    <RefreshCw className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>+{formatINR(rolloverCarryIn)} rollover</span>
                  </span>
                )}
              </div>
              <p
                className={
                  dailySafeToSpend < 0
                    ? 'mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--rose-text)]'
                    : 'mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--text)]'
                }
              >
                {formatINR(dailySafeToSpend)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
                {Number.isFinite(Number(pace.remainingDaysIST ?? pace.daysRemaining))
                  ? `Across ${pace.remainingDaysIST ?? pace.daysRemaining} day${(pace.remainingDaysIST ?? pace.daysRemaining) === 1 ? '' : 's'} left this month`
                  : 'Daily flexible runway'}
              </p>
            </div>

            <div className="frosted-card rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  Projected Month-End Burn
                </p>
                <TrendingUp className="h-4 w-4 shrink-0 text-[#F2A61D]" aria-hidden="true" />
              </div>
              <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--text)]">
                {formatINR(projectedMonthEndBurn)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
                {totalBudget > 0
                  ? `vs ${formatINR(totalBudget)} monthly budget`
                  : 'Based on current month run-rate'}
              </p>
            </div>

            <div className="frosted-card rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--text-muted)]">Money In vs Out</p>
                <span
                  className={
                    netCashflow >= 0
                      ? 'inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/14 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--leaf-text)]'
                      : 'inline-flex items-center gap-1 rounded-full bg-[#D6455D]/14 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--rose-text)]'
                  }
                >
                  {netCashflow >= 0 ? '+' : ''}
                  {formatINR(netCashflow)} net
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-sm tabular-nums">
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--leaf-text)]">
                  <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatINR(incomeTotal)}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatINR(summary.total)}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                Income credited vs expenses logged
              </p>
            </div>

            <div className="frosted-card rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--text-muted)]">Weekly Leak Cap</p>
                <Flame
                  className={
                    weeklyOver
                      ? 'h-4 w-4 shrink-0 text-[var(--rose-text)]'
                      : 'h-4 w-4 shrink-0 text-[#2F9E74]'
                  }
                  aria-hidden="true"
                />
              </div>
              <p
                className={
                  weeklyOver
                    ? 'mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--rose-text)]'
                    : 'mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--text)]'
                }
              >
                {formatINR(weeklySpent)}
              </p>
              {weeklyCap > 0 ? (
                <>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div
                      className="h-full rounded-full transition-all duration-500 ease-out"
                      style={{
                        width: `${weeklyPct}%`,
                        backgroundColor: weeklyOver ? '#D6455D' : '#2F9E74',
                      }}
                    />
                  </div>
                  <p className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
                    {weeklyOver
                      ? `Over ${formatINR(weeklyCap)} weekly cap`
                      : `of ${formatINR(weeklyCap)} weekly cap`}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Set weekly caps in Budgets to guard leaks.
                </p>
              )}
            </div>
          </section>

          {/* Upcoming bills (next 3 days) */}
          <section aria-label="Upcoming bills" className="frosted-card rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-lg font-semibold">
                    Upcoming bills (next 3 days)
                  </h2>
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
                      <p className="truncate text-sm font-semibold text-[var(--text)]">
                        {bill.title}
                      </p>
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
            <section className="frosted-card rounded-2xl p-5" style={edgeGlowStyle(totalMeta.glow)}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-[var(--text-muted)]">Month total</p>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${totalMeta.pillClass}`}
                >
                  <TotalIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{totalMeta.label}</span>
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <p
                  className="font-display text-4xl font-bold tabular-nums"
                  data-testid="money-total"
                >
                  {formatINR(summary.total)}
                </p>
                <UtilizationRing
                  spent={summary.total}
                  budget={totalBudget}
                  stroke={totalMeta.stroke}
                />
              </div>
              <p className="mt-2 text-xs tabular-nums text-[var(--text-muted)]">
                Across all {summary.byCategory.reduce((acc, c) => acc + c.count, 0)} entries in{' '}
                {formatMonthLabel(month)}
                {totalBudget > 0 ? ` · ${formatINR(totalBudget)} budgeted` : ''}.
              </p>
            </section>

            <section className="frosted-card rounded-2xl p-5 md:col-span-2">
              <h2 className="mb-3 font-display text-lg font-semibold">By category</h2>
              {summary.byCategory.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">No spending in this month yet.</p>
              ) : (
                <div className="space-y-3">
                  {summary.byCategory.map((item) => {
                    const limit = budgetMap.get(item.category) || 0;
                    const status = budgetHealthStatus(item.total, limit);
                    const healthMeta = HEALTH_META[status];
                    const HealthIcon = healthMeta.Icon;
                    const over = status === 'over';
                    const widthPct = Math.min(100, (item.total / maxBar) * 100);
                    const bucketLabel =
                      BUCKET_META[savedBuckets[item.category] || 'flexible']?.label;
                    return (
                      <div key={item.category}>
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-sm">
                          <span className="flex flex-wrap items-center gap-1.5 font-medium text-[var(--text)]">
                            <span>{item.category}</span>
                            <span className="text-xs text-[var(--text-muted)]">
                              ({item.count} · {bucketLabel})
                            </span>
                            {limit > 0 && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${healthMeta.pillClass}`}
                              >
                                <HealthIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>{healthMeta.label}</span>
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
                            className="h-full rounded-full transition-all duration-500 ease-out"
                            style={{
                              width: `${widthPct}%`,
                              backgroundColor: over
                                ? '#D6455D'
                                : EXPENSE_CATEGORY_COLORS[item.category] || 'var(--text)',
                              boxShadow: healthMeta.glow ? `0 0 8px ${healthMeta.glow}` : 'none',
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

          {/* Insights: Weekly Money Wrapped + Ask Your Ledger */}
          <section aria-label="Money insights" className="grid gap-5 lg:grid-cols-2">
            <WeeklyMoneyWrapped summary={summary} month={month} />
            <AskMoneyCard month={month} />
          </section>

          {/* Breakdown & Ledger Filters */}
          <section aria-label="Ledger filters" className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Entry type filter"
              >
                {[
                  { value: '', label: 'All entries' },
                  { value: 'expense', label: 'Expenses' },
                  { value: 'income', label: 'Income' },
                ].map((opt) => {
                  const active = entryTypeFilter === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setEntryTypeFilter(opt.value)}
                      className={
                        active
                          ? 'min-h-9 rounded-full bg-[#14213D] px-3 py-1 text-xs font-semibold text-white dark:bg-[#F2A61D] dark:text-[#14213D] cursor-pointer'
                          : 'min-h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--surface-muted)] cursor-pointer'
                      }
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {(byPaymentMethod.length > 0 || paymentMethodFilter) && (
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label="Payment method filters"
                >
                  {(byPaymentMethod.length > 0
                    ? byPaymentMethod
                    : PAYMENT_METHODS.map((m) => ({ payment_method: m }))
                  ).map((item) => {
                    const methodKey = String(
                      item.payment_method ?? item.method ?? item.paymentMethod ?? '',
                    ).toLowerCase();
                    if (!methodKey) return null;
                    const active = paymentMethodFilter === methodKey;
                    const amt = item.total ?? item.amount;
                    return (
                      <button
                        key={methodKey}
                        type="button"
                        onClick={() => setPaymentMethodFilter(active ? '' : methodKey)}
                        aria-pressed={active}
                        className={
                          active
                            ? 'min-h-9 rounded-full bg-[#F2A61D] px-3 py-1 text-xs font-semibold text-[#14213D] cursor-pointer'
                            : 'min-h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer'
                        }
                      >
                        <span>{formatPaymentMethod(methodKey)}</span>
                        {amt !== undefined && (
                          <span className="ml-1.5 tabular-nums opacity-80">{formatINR(amt)}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[#D6455D]/40 bg-[#D6455D]/10 px-3 py-1 text-xs font-semibold text-[var(--rose-text)] hover:bg-[#D6455D]/15 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear filters</span>
                </button>
              )}
            </div>

            {(byTag.length > 0 || tagFilter) && (
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Tag filters"
              >
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)]">
                  <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tags:</span>
                </span>
                {byTag.map((item) => {
                  const tagKey = String(item.tag ?? item.name ?? '')
                    .replace(/^#+/, '')
                    .toLowerCase();
                  if (!tagKey) return null;
                  const active = tagFilter === tagKey;
                  const amt = item.total ?? item.amount;
                  return (
                    <button
                      key={tagKey}
                      type="button"
                      onClick={() => setTagFilter(active ? '' : tagKey)}
                      aria-pressed={active}
                      className={
                        active
                          ? 'min-h-9 rounded-full bg-[#2F9E74] px-3 py-1 text-xs font-semibold text-white cursor-pointer'
                          : 'min-h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer'
                      }
                    >
                      <span>#{tagKey}</span>
                      {amt !== undefined && (
                        <span className="ml-1.5 tabular-nums opacity-80">{formatINR(amt)}</span>
                      )}
                    </button>
                  );
                })}
                {tagFilter &&
                  !byTag.some(
                    (t) =>
                      String(t.tag ?? t.name ?? '')
                        .replace(/^#+/, '')
                        .toLowerCase() === tagFilter,
                  ) && (
                    <button
                      type="button"
                      onClick={() => setTagFilter('')}
                      aria-pressed={true}
                      className="min-h-9 rounded-full bg-[#2F9E74] px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      #{tagFilter} ×
                    </button>
                  )}
              </div>
            )}
          </section>

          {/* Expense list */}
          {expenses.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title={hasActiveFilters ? 'No matching entries' : 'No expenses logged'}
              description={
                hasActiveFilters
                  ? 'Clear active filters or switch months.'
                  : 'Add your first expense for this month to see category bars.'
              }
              actionLabel={hasActiveFilters ? 'Clear filters' : 'Add expense'}
              onAction={hasActiveFilters ? clearAllFilters : openAddForm}
            />
          ) : (
            <div className="flat-panel divide-y divide-[var(--border)] rounded-2xl">
              {expenses.map((expense) => {
                const isIncome = expense.entry_type === 'income';
                const rowTags = Array.isArray(expense.tags) ? expense.tags : [];
                return (
                  <div
                    key={expense.id}
                    className="flex items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-[var(--text)]">
                          {expense.title}
                        </p>
                        {isIncome && (
                          <span className="rounded-full bg-[#2F9E74]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--leaf-text)]">
                            Income
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span>
                          {expense.category} · {formatReadableDate(expense.spent_on)}
                        </span>
                        {expense.payment_method && (
                          <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] uppercase">
                            {formatPaymentMethod(expense.payment_method)}
                          </span>
                        )}
                        {rowTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[11px]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          isIncome
                            ? 'font-semibold tabular-nums text-sm text-[var(--leaf-text)]'
                            : 'font-semibold tabular-nums text-sm'
                        }
                      >
                        {isIncome ? '+' : ''}
                        {formatINR(expense.amount)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete "${expense.title}"`}
                        onClick={() =>
                          deleteExpense.mutate(expense.id, {
                            onError: (err) =>
                              toast.error(err.message || 'Could not delete expense'),
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4 text-[var(--text-muted)]" />
                      </Button>
                    </div>
                  </div>
                );
              })}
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
        </TabsContent>

        <TabsContent value="splits">
          <SplitMoneyTab />
        </TabsContent>

        <TabsContent value="calculators">
          <IndiaCalculatorsPanel />
        </TabsContent>

        <TabsContent value="plan">
          <PlanHubTab />
        </TabsContent>
      </Tabs>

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
        description="Assign monthly limits, buckets, optional weekly caps, and rollover carry-forward."
      >
        <form onSubmit={handleSaveBudgets} className="space-y-3">
          {EXPENSE_CATEGORIES.map((cat) => (
            <div
              key={cat}
              className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3"
            >
              <div className="grid grid-cols-[5.5rem_1fr_7.5rem] items-center gap-2">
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

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2">
                  <Label
                    htmlFor={`weekly-cap-${cat}`}
                    className="mb-0 text-xs text-[var(--text-muted)]"
                  >
                    Weekly cap
                  </Label>
                  <Input
                    id={`weekly-cap-${cat}`}
                    name={`weekly-cap-${cat}`}
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Optional"
                    value={weeklyCapDraft[cat] ?? ''}
                    onChange={(e) =>
                      setWeeklyCapDraft((prev) => ({ ...prev, [cat]: e.target.value }))
                    }
                    className="w-28"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Label
                    htmlFor={`rollover-${cat}`}
                    className="mb-0 text-xs text-[var(--text-muted)]"
                  >
                    Rollover
                  </Label>
                  <Switch
                    id={`rollover-${cat}`}
                    checked={Boolean(rolloverDraft[cat])}
                    onCheckedChange={(checked) =>
                      setRolloverDraft((prev) => ({ ...prev, [cat]: checked }))
                    }
                    aria-label={`${cat} rollover`}
                  />
                </div>
              </div>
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

      <StatementImportSheet open={importOpen} onOpenChange={setImportOpen} />

      <AiPromptBridgeModal
        open={promptOpen}
        onOpenChange={setPromptOpen}
        defaultPresetId="budget_audit"
        defaultDate={today}
        busyItems={[]}
        existingTasks={[]}
        defaultGoalId={null}
      />
    </div>
  );
}
