import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  ArrowRight,
  Ban,
  BookOpen,
  CalendarArrowUp,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  MoonStar,
  Plus,
  ShowerHead,
  Snowflake,
  Sparkles,
  Target,
  Trash2,
  Undo2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DEFAULT_WATER_TARGET,
  GOAL_COLOR_TOKENS,
  MAX_GOALS_PER_USER,
  daysUntilImportantDay,
  getSkyBand,
  minutesNowInTz,
  greetingInTz,
  minutesToTime,
  monthInTz,
  normalizeTodayCardOrder,
  normalizeViewPreferences,
  runLate,
  timeToMinutes,
  todayInTz,
} from '@life-os/shared';
import {
  useApplySchedule,
  useBoard,
  useBudgets,
  useCreateGoal,
  useCreateHabit,
  useDeleteGoal,
  useDeleteHabit,
  useDeleteTask,
  useDiaryEntries,
  useExpenseSummary,
  useGoals,
  useHabits,
  useIcks,
  useLogHabit,
  useLogs,
  useMoveTaskStatus,
  usePlanDay,
  useReplanTasks,
  useShareToCircle,
  useTasksList,
  useUpdateLog,
  useUpdateTask,
  useVision,
  useWeeklyReviewSummary,
} from '../hooks/useQueries.js';
import { useImportantDays } from '../hooks/useImportantDaysQueries.js';
import { PaperSkyHero } from '../components/effects/PaperSkyHero.jsx';
import { CloseDayModal, burst } from '../components/effects/motionUtils.js';
import { WaterWidget } from '../components/widgets/WaterWidget.jsx';
import { MoodWidget } from '../components/widgets/MoodWidget.jsx';
import { FocusTimerWidget } from '../components/widgets/FocusTimerWidget.jsx';
import { SpendingWidget } from '../components/widgets/SpendingWidget.jsx';
import { TodayCalendarCard } from '../components/widgets/TodayCalendarCard.jsx';
import { AiPromptBridgeModal } from '../components/ai/AiPromptBridgeModal.jsx';
import { ErrorState, TodaySkeleton } from '../components/states/States.jsx';
import {
  Button,
  Input,
  Label,
  ResponsiveSheet,
  Select,
  Switch,
} from '../components/ui/primitives.jsx';
import { cn, formatINR, formatMonthLabel, formatReadableDate } from '../lib/utils.js';

const STARTER_HABITS = ['Move 20 minutes', 'Drink 2L water', 'Read 15 pages'];
const NO_GOAL_VALUE = '__none__';
const LATE_SHIFT_OPTIONS = [
  { minutes: 15, label: '+15m' },
  { minutes: 30, label: '+30m' },
  { minutes: 45, label: '+45m' },
  { minutes: 60, label: '+1h' },
];
const WEEK_TARGET_OPTIONS = [1, 2, 3, 4, 5, 6, 7].map((n) => ({
  value: String(n),
  label: `${n} day${n === 1 ? '' : 's'} / week`,
}));

function triggerBurstFromEvent(event, opts) {
  const rect = event?.currentTarget?.getBoundingClientRect?.();
  if (rect && (rect.width > 0 || rect.height > 0)) {
    burst(rect.left + rect.width / 2, rect.top + rect.height / 2, opts);
    return;
  }
  burst(undefined, undefined, opts);
}

function formatCountdownLabel(daysUntil) {
  if (daysUntil === 0) return 'Today';
  if (daysUntil === 1) return 'Tomorrow';
  return `In ${daysUntil}d`;
}

const GOAL_COLOR_STYLES = {
  marigold: {
    label: 'Marigold',
    dot: '#F2A61D',
    pill: 'bg-[#F2A61D]/18 text-[#925E04] dark:text-[#FFD27D] border-[#F2A61D]/40',
  },
  leaf: {
    label: 'Leaf',
    dot: '#2F9E74',
    pill: 'bg-[#2F9E74]/18 text-[#1D6E4F] dark:text-[#7CE5BC] border-[#2F9E74]/40',
  },
  sky: {
    label: 'Sky',
    dot: '#3B82D6',
    pill: 'bg-[#3B82D6]/16 text-[#1E569E] dark:text-[#93C5FD] border-[#3B82D6]/40',
  },
  dusk: {
    label: 'Dusk',
    dot: '#6D59A8',
    pill: 'bg-[#6D59A8]/18 text-[#48377D] dark:text-[#C4B5FD] border-[#6D59A8]/40',
  },
  rose: {
    label: 'Rose',
    dot: '#D6455D',
    pill: 'bg-[#D6455D]/16 text-[#A3273D] dark:text-[#FDA4AF] border-[#D6455D]/40',
  },
};

function GoalPill({ goal }) {
  if (!goal) return null;
  const style = GOAL_COLOR_STYLES[goal.color_token] || GOAL_COLOR_STYLES.marigold;
  return (
    <span
      className={cn(
        'inline-flex max-w-[150px] items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
        style.pill,
      )}
    >
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: style.dot }}
        aria-hidden="true"
      />
      <span className="truncate">{goal.title}</span>
    </span>
  );
}

export default function Today({ user }) {
  const navigate = useNavigate();
  const today = todayInTz(new Date(), 'Asia/Kolkata');
  const month = monthInTz(new Date(), 'Asia/Kolkata');
  const band = getSkyBand(new Date(), 'Asia/Kolkata');
  const greeting = greetingInTz(new Date(), 'Asia/Kolkata');

  const boardQuery = useBoard();
  const tasksQuery = useTasksList({ date: today, q: '', limit: 50 });
  const replanQuery = useReplanTasks(today);
  const goalsQuery = useGoals();
  const habitsQuery = useHabits();
  const icksQuery = useIcks();
  const diaryTodayQuery = useDiaryEntries({ date: today, limit: 1 });
  const logsQuery = useLogs({});
  const visionQuery = useVision(2027);
  const summaryQuery = useExpenseSummary(month);
  const budgetsQuery = useBudgets();
  const importantDaysQuery = useImportantDays();

  const moveStatus = useMoveTaskStatus();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const createGoal = useCreateGoal();
  const deleteGoal = useDeleteGoal();
  const createHabit = useCreateHabit();
  const deleteHabit = useDeleteHabit();
  const logHabit = useLogHabit();
  const updateLog = useUpdateLog();
  const planDay = usePlanDay();
  const applySchedule = useApplySchedule();
  const shareToCircleMutation = useShareToCircle();

  const [preview, setPreview] = useState(null);
  const [undoSnapshot, setUndoSnapshot] = useState(null);
  const [lateUndoState, setLateUndoState] = useState(null);

  const [goalsSheetOpen, setGoalsSheetOpen] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalColor, setGoalColor] = useState('marigold');

  const [habitSheetOpen, setHabitSheetOpen] = useState(false);
  const [habitTitle, setHabitTitle] = useState('');
  const [habitTargetPerWeek, setHabitTargetPerWeek] = useState('5');
  const [habitGoalId, setHabitGoalId] = useState(NO_GOAL_VALUE);

  const [wrapSheetOpen, setWrapSheetOpen] = useState(false);
  const [reflectionNote, setReflectionNote] = useState('');
  const [closeDayOpen, setCloseDayOpen] = useState(false);
  const [closeReflection, setCloseReflection] = useState('');

  const [reviewSheetOpen, setReviewSheetOpen] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [reviewStep, setReviewStep] = useState(1);
  const [shareToCircle, setShareToCircle] = useState(false);
  const [winNote, setWinNote] = useState('');

  const weeklyReviewQuery = useWeeklyReviewSummary({ enabled: reviewSheetOpen });

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = tasksQuery;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const todayTasks = useMemo(() => {
    const pages = tasksQuery.data?.pages || [];
    const list = pages.flatMap((p) => p.tasks);
    return [...list].sort((a, b) =>
      (a.start_time || '99:99').localeCompare(b.start_time || '99:99'),
    );
  }, [tasksQuery.data]);

  const goals = useMemo(() => goalsQuery.data?.goals || [], [goalsQuery.data]);
  const goalsById = useMemo(() => new Map(goals.map((g) => [g.id, g])), [goals]);
  const habits = useMemo(() => habitsQuery.data?.habits || [], [habitsQuery.data]);
  const replanTasks = replanQuery.data?.tasks || [];

  const upcomingImportantDays = useMemo(() => {
    const raw = importantDaysQuery.data?.days || [];
    return raw
      .map((day) => {
        const computed =
          typeof day.daysUntil === 'number'
            ? day.daysUntil
            : daysUntilImportantDay(day.day_date, today, Boolean(day.recurring_yearly));
        return { ...day, daysUntil: computed };
      })
      .filter(
        (day) => typeof day.daysUntil === 'number' && day.daysUntil >= 0 && day.daysUntil <= 14,
      )
      .sort(
        (a, b) =>
          a.daysUntil - b.daysUntil || String(a.title || '').localeCompare(String(b.title || '')),
      );
  }, [importantDaysQuery.data, today]);

  const scheduledTasks = todayTasks.filter((t) => t.start_time);
  const scheduledOpenTasks = scheduledTasks.filter((t) => t.status !== 'DONE');
  const doneTodayCount = todayTasks.filter((t) => t.status === 'DONE').length;
  const habitsDoneCount = habits.filter((h) => h.today_status === 'DONE').length;
  const doingNow = boardQuery.data?.columns?.IN_PROGRESS || [];
  const mountain = boardQuery.data?.mountain || { linkedDone: 0, linkedTotal: 0, percent: 0 };
  const logs = logsQuery.data?.logs || [];
  const todayLog = logs.find((l) => l.log_date === today) || {
    water_count: 0,
    mood_pixel: null,
    focus_minutes: 0,
    bath_done: false,
    reflection_note: null,
    wrapped_up_at: null,
  };
  const waterTarget = user?.preferences?.waterReminder?.targetGlasses || DEFAULT_WATER_TARGET;
  const bathAddonEnabled = Boolean(user?.preferences?.bathReminder?.enabled);
  const viewPrefs = normalizeViewPreferences(user?.preferences);
  const cardOrder = normalizeTodayCardOrder(viewPrefs.todayCardOrder);
  const hiddenCardsSet = new Set(viewPrefs.todayHiddenCards);
  const visibleCardOrder = cardOrder.filter((key) => !hiddenCardsSet.has(key));
  const hasVisibleMoodOrFocus =
    visibleCardOrder.includes('Mood') || visibleCardOrder.includes('Focus');
  const anchorQuote = visionQuery.data?.vision?.anchor_quote || '';
  const visionCategories = visionQuery.data?.vision?.categories || [];
  const visionItemCount = visionCategories.reduce(
    (sum, category) => sum + (category.items?.length || 0),
    0,
  );
  const icks = icksQuery.data?.icks || [];
  const activeIcks = icks.filter((item) => item.is_active);
  const pledgedTodayCount = activeIcks.filter((item) => item.pledged_today).length;
  const savings2027 = icksQuery.data?.savings_2027 || {
    total_inr_saved: 0,
    total_minutes_saved: 0,
    clean_pledge_days: 0,
  };

  const isLoading =
    boardQuery.isLoading || tasksQuery.isLoading || logsQuery.isLoading || summaryQuery.isLoading;
  const hasError =
    boardQuery.isError || tasksQuery.isError || logsQuery.isError || summaryQuery.isError;

  if (isLoading) return <TodaySkeleton />;
  if (hasError) {
    return (
      <ErrorState
        message="Could not load today’s overview."
        onRetry={() => {
          boardQuery.refetch();
          tasksQuery.refetch();
          logsQuery.refetch();
          summaryQuery.refetch();
        }}
      />
    );
  }

  async function handleOpenPlan() {
    try {
      const plan = await planDay.mutateAsync({ date: today, includeInbox: true });
      setPreview(plan);
    } catch (err) {
      toast.error(err.message || 'Could not generate plan');
    }
  }

  async function handleApplyPlan() {
    if (!preview || preview.placements.length === 0) {
      setPreview(null);
      return;
    }
    const previous = preview.placements.map((p) => ({
      id: p.id,
      task_date: p.previous.task_date,
      start_time: p.previous.start_time,
      end_time: p.previous.end_time,
    }));
    try {
      await applySchedule.mutateAsync(
        preview.placements.map((p) => ({
          id: p.id,
          task_date: p.task_date,
          start_time: p.start_time,
          end_time: p.end_time,
        })),
      );
      setUndoSnapshot(previous);
      setPreview(null);
      toast.success(`Scheduled ${previous.length} task${previous.length === 1 ? '' : 's'}`);
    } catch (err) {
      toast.error(err.message || 'Could not apply schedule');
    }
  }

  async function handleUndoPlan() {
    if (!undoSnapshot) return;
    try {
      await applySchedule.mutateAsync(undoSnapshot);
      setUndoSnapshot(null);
      toast.success('Restored previous schedule');
    } catch (err) {
      toast.error(err.message || 'Could not undo schedule');
    }
  }

  async function handleRunLate(shiftMin) {
    const movableBlocks = scheduledOpenTasks
      .map((task) => {
        const startMin = timeToMinutes(task.start_time);
        if (startMin === null) return null;
        const parsedEnd = timeToMinutes(task.end_time);
        const durationMin =
          parsedEnd !== null && parsedEnd > startMin
            ? parsedEnd - startMin
            : Math.max(5, Number(task.duration_min) || 30);
        const endMin =
          parsedEnd !== null && parsedEnd > startMin ? parsedEnd : startMin + durationMin;
        return {
          id: task.id,
          startMin,
          endMin,
          durationMin,
          locked: false,
          task_date: task.task_date || today,
          orig_start_time: task.start_time,
          orig_end_time: task.end_time || null,
        };
      })
      .filter(Boolean);

    if (movableBlocks.length === 0) {
      toast.message('No open scheduled blocks to shift right now.');
      return;
    }

    const nowMin = minutesNowInTz(new Date(), 'Asia/Kolkata');
    const result = runLate(movableBlocks, shiftMin, nowMin, [], 23 * 60);
    const originalById = new Map(result.snapshot.map((block) => [block.id, block]));

    const updates = [];
    const previous = [];
    for (const block of result.blocks) {
      const orig = originalById.get(block.id);
      if (!orig) continue;
      if (block.startMin === orig.startMin && block.endMin === orig.endMin) continue;
      if (block.endMin <= block.startMin || block.startMin < 0 || block.endMin > 1439) continue;
      updates.push({
        id: block.id,
        task_date: orig.task_date,
        start_time: minutesToTime(block.startMin),
        end_time: minutesToTime(block.endMin),
      });
      previous.push({
        id: orig.id,
        task_date: orig.task_date,
        start_time: orig.orig_start_time,
        end_time: orig.orig_end_time,
      });
    }

    if (updates.length === 0) {
      toast.message(
        result.overflow.length > 0
          ? 'No space left before 23:00 — adjust remaining blocks manually.'
          : 'No upcoming scheduled blocks needed shifting.',
      );
      return;
    }

    try {
      await applySchedule.mutateAsync(updates);
      setLateUndoState({
        previous,
        shiftMin,
        shiftedCount: updates.length,
        overflowCount: result.overflow.length,
      });
      toast.success(
        `Shifted ${updates.length} block${updates.length === 1 ? '' : 's'} by +${shiftMin === 60 ? '1h' : `${shiftMin}m`}`,
      );
    } catch (err) {
      toast.error(err.message || 'Could not shift schedule');
    }
  }

  async function handleUndoLate() {
    if (!lateUndoState?.previous?.length) return;
    try {
      await applySchedule.mutateAsync(lateUndoState.previous);
      setLateUndoState(null);
      toast.success('Restored previous block times');
    } catch (err) {
      toast.error(err.message || 'Could not undo shift');
    }
  }

  function handleOpenCloseDay() {
    setCloseReflection(todayLog.reflection_note || '');
    setCloseDayOpen(true);
  }

  async function handleSaveCloseDay(event) {
    event?.preventDefault?.();
    try {
      await updateLog.mutateAsync({
        date: today,
        reflection_note: closeReflection.trim() || null,
        wrapped_up: true,
      });
      setCloseDayOpen(false);
      toast.success('Postcard saved. Rest well.');
    } catch (err) {
      toast.error(err.message || 'Could not save evening postcard');
    }
  }

  async function handleCreateGoal(event) {
    event.preventDefault();
    if (!goalTitle.trim()) {
      toast.error('Enter a goal title');
      return;
    }
    try {
      await createGoal.mutateAsync({
        title: goalTitle.trim(),
        color_token: goalColor,
      });
      setGoalTitle('');
      toast.success('2027 goal added');
    } catch (err) {
      toast.error(err.message || 'Could not add goal');
    }
  }

  async function handleDeleteGoal(id) {
    try {
      await deleteGoal.mutateAsync(id);
      toast.success('Goal removed');
    } catch (err) {
      toast.error(err.message || 'Could not remove goal');
    }
  }

  function handleOpenWrapUp() {
    setReflectionNote(todayLog.reflection_note || '');
    setWrapSheetOpen(true);
  }

  async function handleSaveWrapUp(event) {
    event.preventDefault();
    try {
      await updateLog.mutateAsync({
        date: today,
        reflection_note: reflectionNote.trim() || null,
        wrapped_up: true,
      });
      setWrapSheetOpen(false);
      toast.success('Day wrapped up');
    } catch (err) {
      toast.error(err.message || 'Could not wrap up day');
    }
  }

  function handleOpenWeeklyReview() {
    setReviewStep(1);
    setShareToCircle(false);
    setWinNote('');
    setReviewSheetOpen(true);
  }

  async function handleFinishWeeklyReview() {
    if (shareToCircle) {
      try {
        await shareToCircleMutation.mutateAsync({
          week_start: weeklyReviewQuery.data?.week_start,
          win_note: winNote.trim(),
        });
        toast.success('Weekly summary shared to Circle');
      } catch (err) {
        toast.error(err.message || 'Could not share summary to Circle');
        return;
      }
    }
    setReviewSheetOpen(false);
  }

  async function handleReplanMoveToday(task) {
    try {
      await updateTask.mutateAsync({
        id: task.id,
        task_date: today,
        start_time: null,
        end_time: null,
      });
      toast.success(`Moved "${task.title}" to today`);
    } catch (err) {
      toast.error(err.message || 'Could not move task to today');
    }
  }

  async function handleReplanBacklog(task) {
    try {
      await updateTask.mutateAsync({
        id: task.id,
        task_date: null,
        start_time: null,
        end_time: null,
      });
      toast.success(`Moved "${task.title}" to inbox`);
    } catch (err) {
      toast.error(err.message || 'Could not move task to backlog');
    }
  }

  async function handleReplanDrop(task) {
    try {
      await deleteTask.mutateAsync(task.id);
      toast.success(`Dropped "${task.title}"`);
    } catch (err) {
      toast.error(err.message || 'Could not drop task');
    }
  }

  async function handleCreateHabit(event) {
    event.preventDefault();
    if (!habitTitle.trim()) {
      toast.error('Enter a habit title');
      return;
    }
    try {
      await createHabit.mutateAsync({
        title: habitTitle.trim(),
        target_per_week: Number(habitTargetPerWeek) || 5,
        goal_id: habitGoalId === NO_GOAL_VALUE ? null : habitGoalId,
      });
      setHabitTitle('');
      setHabitTargetPerWeek('5');
      setHabitGoalId(NO_GOAL_VALUE);
      setHabitSheetOpen(false);
      toast.success('Habit added');
    } catch (err) {
      toast.error(err.message || 'Could not add habit');
    }
  }

  async function handleAddStarterHabit(starterTitle) {
    try {
      await createHabit.mutateAsync({
        title: starterTitle,
        target_per_week: 5,
      });
      toast.success(`Added "${starterTitle}"`);
    } catch (err) {
      toast.error(err.message || 'Could not add habit');
    }
  }

  async function handleToggleHabitDone(habit, event) {
    const nextStatus = habit.today_status === 'DONE' ? null : 'DONE';
    if (nextStatus === 'DONE') {
      triggerBurstFromEvent(event, { count: 10, word: 'Nice!' });
    }
    try {
      await logHabit.mutateAsync({ id: habit.id, date: today, status: nextStatus });
    } catch (err) {
      toast.error(err.message || 'Could not update habit');
    }
  }

  async function handleToggleHabitFreeze(habit) {
    const nextStatus = habit.today_status === 'FROZEN' ? null : 'FROZEN';
    try {
      await logHabit.mutateAsync({ id: habit.id, date: today, status: nextStatus });
      if (nextStatus === 'FROZEN') {
        toast.success(`Frozen "${habit.title}" for today — strength preserved`);
      }
    } catch (err) {
      toast.error(err.message || 'Could not freeze habit');
    }
  }

  async function handleDeleteHabit(habit) {
    try {
      await deleteHabit.mutateAsync(habit.id);
      toast.success(`Removed "${habit.title}"`);
    } catch (err) {
      toast.error(err.message || 'Could not remove habit');
    }
  }

  function renderOrderedCard(cardKey) {
    switch (cardKey) {
      case 'Important Days': {
        if (upcomingImportantDays.length === 0 && !importantDaysQuery.isError) {
          return null;
        }
        return (
          <section
            key="Important Days"
            data-today-card="Important Days"
            aria-label="Important Days in the next 14 days"
            className="flat-panel rounded-2xl px-4 py-3.5 sm:px-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 shrink-0 text-[#F2A61D]" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-[var(--text)]">
                  Important Days
                </h2>
                <span className="text-xs font-medium text-[var(--text-muted)]">Next 14 days</span>
              </div>
              <Link
                to="/workspace"
                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-[var(--text-muted)] underline-offset-4 hover:text-[var(--text)] hover:underline"
              >
                <span>Manage</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {importantDaysQuery.isError ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--rose-text)]">Could not load upcoming dates.</p>
                <Button variant="outline" size="sm" onClick={() => importantDaysQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {upcomingImportantDays.map((day) => {
                  const isToday = day.daysUntil === 0;
                  return (
                    <Link
                      key={day.id}
                      to="/workspace"
                      className={cn(
                        'inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                        isToday
                          ? 'border-[#F2A61D]/60 bg-[#F2A61D]/20 text-[var(--text)]'
                          : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[#F2A61D]/50',
                      )}
                    >
                      <span className="truncate max-w-[160px]">{day.title}</span>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums',
                          isToday
                            ? 'bg-[#F2A61D] text-[#14213D]'
                            : 'bg-[var(--surface)] text-[var(--text-muted)]',
                        )}
                      >
                        {formatCountdownLabel(day.daysUntil)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        );
      }

      case 'Goals':
        return (
          <section
            key="Goals"
            data-today-card="Goals"
            aria-label="2027 Goals"
            className="flat-panel rounded-2xl p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link
                  to="/tasks"
                  className="group inline-flex min-h-11 items-center gap-2 font-display text-lg font-semibold text-[var(--text)] underline-offset-4 hover:underline"
                >
                  <Target className="h-4 w-4 text-[#F2A61D]" aria-hidden="true" />
                  <span>2027 Goals</span>
                  <ArrowRight
                    className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                  {goals.length} / {MAX_GOALS_PER_USER}
                </span>
              </div>
              <Button variant="outline" size="sm" onClick={() => setGoalsSheetOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {goals.length === 0 ? 'Add goal' : 'Manage goals'}
              </Button>
            </div>

            {goals.length === 0 ? (
              <p className="mt-2.5 text-sm text-[var(--text-muted)]">
                Set up to {MAX_GOALS_PER_USER} north-star goals for 2027 and link them to your
                tasks.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {goals.map((goal) => {
                  const style = GOAL_COLOR_STYLES[goal.color_token] || GOAL_COLOR_STYLES.marigold;
                  return (
                    <div
                      key={goal.id}
                      className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: style.dot }}
                            aria-hidden="true"
                          />
                          <p className="truncate text-xs font-semibold text-[var(--text)]">
                            {goal.title}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
                          {goal.done_tasks}/{goal.total_tasks}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${goal.progress_pct}%`,
                            backgroundColor: style.dot,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );

      case 'Tasks':
        return (
          <div
            key="Tasks"
            data-today-card="Tasks"
            data-tour-step="today-work"
            className="grid grid-cols-1 gap-6 lg:grid-cols-3"
          >
            <section className="flat-panel min-w-0 rounded-2xl p-5 lg:col-span-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <Link
                  to="/tasks"
                  className="group inline-flex min-h-11 items-center gap-2 font-display text-xl font-semibold text-[var(--text)] underline-offset-4 hover:underline"
                >
                  <span>Timeline</span>
                  <ArrowRight
                    className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <span className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                  {scheduledTasks.length} scheduled
                </span>
              </div>

              {(scheduledOpenTasks.length > 0 || lateUndoState) && (
                <div className="mb-4 space-y-2">
                  {scheduledOpenTasks.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Running late?
                      </span>
                      <div
                        className="flex flex-wrap gap-1.5"
                        role="group"
                        aria-label="Shift remaining tasks later"
                      >
                        {LATE_SHIFT_OPTIONS.map((opt) => (
                          <button
                            key={opt.minutes}
                            type="button"
                            disabled={applySchedule.isPending}
                            onClick={() => handleRunLate(opt.minutes)}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs font-semibold tabular-nums text-[var(--text)] transition-colors hover:border-[#F2A61D] hover:bg-[#F2A61D]/15 disabled:opacity-50 cursor-pointer"
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {lateUndoState && (
                    <div
                      role="status"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F2A61D]/45 bg-[#F2A61D]/12 px-3.5 py-2 text-xs text-[var(--text)]"
                    >
                      <span className="min-w-0">
                        Shifted {lateUndoState.shiftedCount} block
                        {lateUndoState.shiftedCount === 1 ? '' : 's'} by +
                        {lateUndoState.shiftMin === 60 ? '1h' : `${lateUndoState.shiftMin}m`}
                        {lateUndoState.overflowCount > 0
                          ? ` · ${lateUndoState.overflowCount} stayed unshifted past 23:00`
                          : ''}
                        .
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={applySchedule.isPending}
                        onClick={handleUndoLate}
                        className="min-h-11"
                      >
                        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Undo
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {scheduledTasks.length === 0 ? (
                <div className="rounded-xl bg-[var(--surface-muted)] px-4 py-8 text-center">
                  <Clock
                    className="mx-auto mb-2 h-6 w-6 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-[var(--text)]">
                    No time blocks scheduled yet
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Tap “Plan my day” to place open tasks around your energy.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {scheduledTasks.map((task) => {
                    const isDone = task.status === 'DONE';
                    const linkedGoal = task.goal_id ? goalsById.get(task.goal_id) : null;
                    return (
                      <li key={task.id} className="flex min-w-0 items-center gap-3 py-3">
                        <span className="w-16 shrink-0 text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                          {task.start_time}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              className={`truncate text-sm font-medium ${
                                isDone
                                  ? 'line-through text-[var(--text-muted)]'
                                  : 'text-[var(--text)]'
                              }`}
                            >
                              {task.title}
                            </p>
                            <GoalPill goal={linkedGoal} />
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">
                            {task.start_time}–{task.end_time || '—'} · {task.energy_level} energy
                          </p>
                        </div>
                        {!task.on_board && (
                          <Button
                            variant={isDone ? 'leaf' : 'outline'}
                            size="sm"
                            onClick={(event) => {
                              if (!isDone) {
                                triggerBurstFromEvent(event, { count: 12, word: 'Done!' });
                              }
                              moveStatus.mutate({ id: task.id, status: isDone ? 'TODO' : 'DONE' });
                            }}
                          >
                            {isDone ? 'Done' : 'Complete'}
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="flat-panel min-w-0 rounded-2xl p-5">
              <div className="mb-4 flex items-center justify-between">
                <Link
                  to="/board"
                  className="group inline-flex min-h-11 items-center gap-2 font-display text-xl font-semibold text-[var(--text)] underline-offset-4 hover:underline"
                >
                  <span>Doing now</span>
                  <ArrowRight
                    className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <span className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                  {doingNow.length} / 3
                </span>
              </div>

              {doingNow.length === 0 ? (
                <div className="rounded-xl bg-[var(--surface-muted)] px-4 py-8 text-center">
                  <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-[var(--text-muted)]" />
                  <p className="text-sm font-medium">Nothing in progress</p>
                  <Link
                    to="/board"
                    className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
                  >
                    Open board
                  </Link>
                </div>
              ) : (
                <ul className="space-y-3">
                  {doingNow.map((card) => {
                    const linkedGoal = card.goal_id ? goalsById.get(card.goal_id) : null;
                    return (
                      <li
                        key={card.id}
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5"
                      >
                        <p className="break-words text-sm font-semibold text-[var(--text)]">
                          {card.title}
                        </p>
                        {linkedGoal && (
                          <div className="mt-2">
                            <GoalPill goal={linkedGoal} />
                          </div>
                        )}
                        <div className="mt-3 flex justify-end">
                          <Button
                            size="sm"
                            variant="leaf"
                            onClick={(event) => {
                              triggerBurstFromEvent(event, { count: 14, word: 'One less thing' });
                              moveStatus.mutate({ id: card.id, status: 'DONE' });
                            }}
                          >
                            Mark done
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        );

      case 'Mood':
        return (
          <div key="Mood" data-today-card="Mood" className="min-w-0">
            <MoodWidget date={today} mood={todayLog.mood_pixel} recentLogs={logs} />
          </div>
        );

      case 'Focus':
        return (
          <div key="Focus" data-today-card="Focus" className="min-w-0">
            <FocusTimerWidget date={today} focusMinutes={todayLog.focus_minutes} />
          </div>
        );

      case 'Habits':
        return (
          <section
            key="Habits"
            data-today-card="Habits"
            id="today-habits-card"
            data-tour-step="today-habits"
            aria-label="Habits"
            className="flat-panel rounded-2xl p-5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2">
                <Flame className="mt-1.5 h-5 w-5 shrink-0 text-[#F2A61D]" aria-hidden="true" />
                <div>
                  <button
                    type="button"
                    onClick={() => navigate('/circle')}
                    className="group inline-flex min-h-11 items-center gap-2 text-left font-display text-lg font-semibold text-[var(--text)] underline-offset-4 hover:underline cursor-pointer"
                  >
                    <span>Habits</span>
                    <ArrowRight
                      className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                  <p className="text-xs text-[var(--text-muted)]">
                    Gentle strength % · miss a day without resetting, or freeze 1 day per week.
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setHabitTitle('');
                  setHabitTargetPerWeek('5');
                  setHabitGoalId(NO_GOAL_VALUE);
                  setHabitSheetOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add habit
              </Button>
            </div>

            {habitsQuery.isLoading ? (
              <p className="py-4 text-sm text-[var(--text-muted)]">Loading habits…</p>
            ) : habitsQuery.isError ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--surface-muted)] p-4">
                <p className="text-sm text-[var(--rose-text)]">Could not load habits.</p>
                <Button variant="outline" size="sm" onClick={() => habitsQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : habits.length === 0 ? (
              <div className="rounded-xl bg-[var(--surface-muted)] p-4">
                <p className="text-sm font-medium text-[var(--text)]">
                  Start with one small daily anchor
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Tap a starter habit below to create it in one tap, or add your own.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {STARTER_HABITS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      disabled={createHabit.isPending}
                      onClick={() => handleAddStarterHabit(starter)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm font-semibold text-[var(--text)] hover:border-[#F2A61D] hover:bg-[#F2A61D]/15 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4 text-[#F2A61D]" aria-hidden="true" />
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {habits.map((habit) => {
                  const linkedGoal = habit.goal_id ? goalsById.get(habit.goal_id) : null;
                  const isDone = habit.today_status === 'DONE';
                  const isFrozen = habit.today_status === 'FROZEN';
                  return (
                    <li
                      key={habit.id}
                      className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-[var(--text)]">
                            {habit.title}
                          </p>
                          <GoalPill goal={linkedGoal} />
                          <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--text)]">
                            {habit.strength_pct}% strength
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-3">
                          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                            <div
                              className="h-full rounded-full bg-[#2F9E74] transition-all duration-200"
                              style={{ width: `${habit.strength_pct}%` }}
                            />
                          </div>
                          <span className="text-xs tabular-nums text-[var(--text-muted)]">
                            {habit.week_done_count}/{habit.target_per_week} this wk
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant={isDone ? 'leaf' : 'outline'}
                          disabled={logHabit.isPending}
                          onClick={(event) => handleToggleHabitDone(habit, event)}
                          aria-pressed={isDone}
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          {isDone ? 'Done' : 'Done'}
                        </Button>
                        <Button
                          size="sm"
                          variant={isFrozen ? 'secondary' : 'outline'}
                          disabled={logHabit.isPending}
                          onClick={() => handleToggleHabitFreeze(habit)}
                          aria-pressed={isFrozen}
                          className={
                            isFrozen
                              ? 'border-[#3B82D6]/50 bg-[#3B82D6]/15 text-[#1E569E] dark:text-[#93C5FD]'
                              : ''
                          }
                        >
                          <Snowflake className="h-4 w-4" aria-hidden="true" />
                          {isFrozen ? 'Frozen' : 'Freeze'}
                          <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[var(--text-muted)]">
                            {habit.week_freeze_used && !isFrozen ? '0/wk' : '1/wk'}
                          </span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete habit "${habit.title}"`}
                          disabled={deleteHabit.isPending}
                          onClick={() => handleDeleteHabit(habit)}
                        >
                          <Trash2 className="h-4 w-4 text-[var(--text-muted)]" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );

      case 'Vision':
        return (
          <section
            key="Vision"
            data-today-card="Vision"
            aria-label="Vision Board summary"
            className="flat-panel min-w-0 rounded-2xl p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <Link
                to="/vision"
                className="group inline-flex min-h-11 items-center gap-2 font-display text-lg font-semibold text-[var(--text)] underline-offset-4 hover:underline"
              >
                <Sparkles className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
                <span>Vision Board</span>
                <ArrowRight
                  className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
              <span className="text-xs font-medium tabular-nums text-[var(--text-muted)]">
                {visionItemCount} item{visionItemCount === 1 ? '' : 's'}
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              {anchorQuote
                ? `“${anchorQuote}”`
                : 'Set your 2027 anchor quote, pin inspiration, and export a 365-dot lockscreen wallpaper.'}
            </p>
            <p className="mt-3 text-xs font-medium tabular-nums text-[var(--text-muted)]">
              Mountain climb: {mountain.linkedDone} / {mountain.linkedTotal} linked tasks done (
              {mountain.percent}%)
            </p>
          </section>
        );

      case 'Ick List':
        return (
          <section
            key="Ick List"
            data-today-card="Ick List"
            aria-label="Ick List summary"
            className="flat-panel min-w-0 rounded-2xl p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigate('/icks')}
                className="group inline-flex min-h-11 items-center gap-2 text-left font-display text-lg font-semibold text-[var(--text)] underline-offset-4 hover:underline cursor-pointer"
              >
                <Ban className="h-5 w-5 text-[var(--rose-text)]" aria-hidden="true" />
                <span>Ick List</span>
                <ArrowRight
                  className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
              <span className="text-xs font-medium tabular-nums text-[var(--text-muted)]">
                {activeIcks.length} active
              </span>
            </div>
            {icksQuery.isLoading ? (
              <p className="mt-2 text-sm text-[var(--text-muted)]">Loading icks…</p>
            ) : icksQuery.isError ? (
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-sm text-[var(--rose-text)]">Could not load ick summary.</p>
                <Button variant="outline" size="sm" onClick={() => icksQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : activeIcks.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                Name habits to drop, build counter-goals, and track rupees &amp; minutes saved in
                2027.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-display text-2xl font-bold tabular-nums text-[var(--leaf-text)]">
                  {formatINR(savings2027.total_inr_saved)}
                </p>
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  {pledgedTodayCount}/{activeIcks.length} pledged today ·{' '}
                  {savings2027.clean_pledge_days} clean day
                  {savings2027.clean_pledge_days === 1 ? '' : 's'}
                </p>
              </div>
            )}
          </section>
        );

      case 'Diary':
        return (
          <section
            key="Diary"
            data-today-card="Diary"
            aria-label="Diary"
            className="flat-panel rounded-2xl p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <Link
                to="/diary"
                className="group inline-flex min-h-11 items-center gap-2 font-display text-lg font-semibold text-[var(--text)] underline-offset-4 hover:underline"
              >
                <BookOpen className="h-4 w-4 text-[#F2A61D]" aria-hidden="true" />
                <span>Diary</span>
                <ArrowRight
                  className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
              <span className="text-xs font-medium text-[var(--text-muted)]">Private</span>
            </div>
            {diaryTodayQuery.isLoading ? (
              <p className="mt-2 text-sm text-[var(--text-muted)]">Loading today’s note…</p>
            ) : diaryTodayQuery.isError ? (
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-sm text-[var(--rose-text)]">Could not load diary preview.</p>
                <Button variant="outline" size="sm" onClick={() => diaryTodayQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : (
              (() => {
                const todayEntry = diaryTodayQuery.data?.pages?.[0]?.entries?.[0];
                if (!todayEntry) {
                  return (
                    <p className="mt-2 text-sm text-[var(--text-muted)]">
                      Capture a private reflection, mood, tags, or a photo for today.
                    </p>
                  );
                }
                return (
                  <div className="mt-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text)]">
                        {todayEntry.title || 'Untitled entry'}
                      </p>
                      {todayEntry.content && (
                        <p className="mt-0.5 line-clamp-2 text-sm text-[var(--text-muted)]">
                          {todayEntry.content}
                        </p>
                      )}
                    </div>
                    {todayEntry.mood_emoji && (
                      <span className="shrink-0 text-xl" aria-hidden="true">
                        {todayEntry.mood_emoji}
                      </span>
                    )}
                  </div>
                );
              })()
            )}
          </section>
        );

      case 'Calendar':
        return (
          <div key="Calendar" data-today-card="Calendar">
            <TodayCalendarCard today={today} />
          </div>
        );

      case 'Spending':
        return (
          <div key="Spending" data-today-card="Spending">
            <SpendingWidget
              month={month}
              summary={summaryQuery.data}
              budgets={budgetsQuery.data?.budgets || []}
            />
          </div>
        );

      default:
        return null;
    }
  }

  function renderOrderedDashboardSections() {
    const sections = [];
    let waterPlaced = !hasVisibleMoodOrFocus;
    let i = 0;

    while (i < visibleCardOrder.length) {
      const cardKey = visibleCardOrder[i];
      const nextKey = visibleCardOrder[i + 1];

      if (cardKey === 'Mood' || cardKey === 'Focus') {
        if (!waterPlaced) {
          waterPlaced = true;
          if (nextKey === 'Mood' || nextKey === 'Focus') {
            sections.push(
              <section
                key="daily-habits-grid"
                aria-label="Daily habits"
                className="grid grid-cols-1 gap-4 md:grid-cols-3 [&>*]:min-w-0"
              >
                <WaterWidget
                  date={today}
                  count={todayLog.water_count}
                  targetGlasses={waterTarget}
                />
                {renderOrderedCard(cardKey)}
                {renderOrderedCard(nextKey)}
              </section>,
            );
            i += 2;
            continue;
          }
          sections.push(
            <section
              key="daily-habits-grid"
              aria-label="Daily habits"
              className="grid grid-cols-1 gap-4 md:grid-cols-2 [&>*]:min-w-0"
            >
              <WaterWidget date={today} count={todayLog.water_count} targetGlasses={waterTarget} />
              {renderOrderedCard(cardKey)}
            </section>,
          );
          i += 1;
          continue;
        }
        sections.push(renderOrderedCard(cardKey));
        i += 1;
        continue;
      }

      if (
        (cardKey === 'Vision' && nextKey === 'Ick List') ||
        (cardKey === 'Ick List' && nextKey === 'Vision')
      ) {
        sections.push(
          <div key="vision-ick-pair" className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {renderOrderedCard(cardKey)}
            {renderOrderedCard(nextKey)}
          </div>,
        );
        i += 2;
        continue;
      }

      const rendered = renderOrderedCard(cardKey);
      if (rendered) {
        sections.push(rendered);
      }
      i += 1;
    }

    return sections;
  }

  return (
    <div className="space-y-6">
      <div data-tour-step="sky-hero">
        <PaperSkyHero
          band={band}
          progress={mountain.percent}
          linkedDone={mountain.linkedDone}
          linkedTotal={mountain.linkedTotal}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-medium opacity-85">{formatReadableDate(today)}</p>
              <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">
                {greeting}, {user?.name?.split(' ')[0] || user?.username}
              </h1>
              {anchorQuote && (
                <Link
                  to="/vision"
                  className="mt-2 inline-flex max-w-xl items-center gap-1.5 text-sm font-medium opacity-90 underline-offset-4 hover:underline sm:text-base"
                >
                  <span>“{anchorQuote}”</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </Link>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={handleOpenPlan} disabled={planDay.isPending}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {planDay.isPending ? 'Planning…' : 'Plan my day'}
              </Button>
              <Button
                variant="secondary"
                className="bg-white/90 text-[#14213D] border-transparent hover:bg-white"
                onClick={handleOpenWrapUp}
              >
                <MoonStar className="h-4 w-4" aria-hidden="true" />
                {todayLog.wrapped_up_at ? 'Wrapped up' : 'Wrap Up Day'}
              </Button>
              <Button
                variant="secondary"
                className="bg-[#0e1730]/82 text-[#f4f7fc] border border-white/20 hover:bg-[#0e1730]"
                onClick={handleOpenCloseDay}
              >
                <MoonStar className="h-4 w-4 text-[#f6d98e]" aria-hidden="true" />
                Close the Day
              </Button>
              <Button
                variant="secondary"
                className="bg-white/90 text-[#14213D] border-transparent hover:bg-white"
                onClick={handleOpenWeeklyReview}
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                Weekly Review
              </Button>
              <Button
                variant="secondary"
                className="bg-white/90 text-[#14213D] border-transparent hover:bg-white"
                onClick={() => setPromptOpen(true)}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                AI Prompt
              </Button>
              {undoSnapshot && (
                <Button
                  variant="secondary"
                  className="bg-white/90 text-[#14213D] border-transparent hover:bg-white"
                  onClick={handleUndoPlan}
                  disabled={applySchedule.isPending}
                >
                  <Undo2 className="h-4 w-4" aria-hidden="true" />
                  Undo plan
                </Button>
              )}
            </div>
          </div>

          {/* Frosted-glass Today summary strip over the Seasonal Sky hero */}
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => navigate('/tasks')}
              className="sky-glass-card group min-w-0 rounded-xl px-3.5 py-2.5 text-left transition-opacity hover:opacity-95 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                  Today’s tasks
                </p>
                <ArrowRight
                  className="h-3.5 w-3.5 opacity-70 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-0.5 font-display text-lg font-bold tabular-nums">
                {doneTodayCount} / {todayTasks.length}
              </p>
            </button>
            <button
              type="button"
              onClick={() => navigate('/board')}
              className="sky-glass-card group min-w-0 rounded-xl px-3.5 py-2.5 text-left transition-opacity hover:opacity-95 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                  Doing now
                </p>
                <ArrowRight
                  className="h-3.5 w-3.5 opacity-70 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-0.5 font-display text-lg font-bold tabular-nums">
                {doingNow.length} / 3
              </p>
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('today-water-card')?.scrollIntoView({ block: 'nearest' })
              }
              className="sky-glass-card group min-w-0 rounded-xl px-3.5 py-2.5 text-left transition-opacity hover:opacity-95 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                  Water
                </p>
                <ArrowRight
                  className="h-3.5 w-3.5 opacity-70 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-0.5 font-display text-lg font-bold tabular-nums">
                {todayLog.water_count} / {waterTarget}
              </p>
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('today-focus-card')?.scrollIntoView({ block: 'nearest' })
              }
              className="sky-glass-card group min-w-0 rounded-xl px-3.5 py-2.5 text-left transition-opacity hover:opacity-95 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                  Focus
                </p>
                <ArrowRight
                  className="h-3.5 w-3.5 opacity-70 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-0.5 font-display text-lg font-bold tabular-nums">
                {todayLog.focus_minutes}m
              </p>
            </button>
          </div>
        </PaperSkyHero>
      </div>

      {/* Replan Yesterday card (rendered ONLY when incomplete tasks exist with task_date < today) */}
      {replanTasks.length > 0 && (
        <section
          aria-label="Replan Yesterday"
          className="flat-panel rounded-2xl border-[#F2A61D]/50 p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarArrowUp className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-semibold">Replan Yesterday</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Unfinished tasks from earlier days. Move them forward or let them go.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#F2A61D]/18 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#925E04] dark:text-[#FFD27D]">
              {replanTasks.length} open
            </span>
          </div>

          <ul className="divide-y divide-[var(--border)]">
            {replanTasks.map((task) => {
              const linkedGoal = task.goal_id ? goalsById.get(task.goal_id) : null;
              const isBusy = updateTask.isPending || deleteTask.isPending;
              return (
                <li
                  key={task.id}
                  className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-[var(--text)]">
                        {task.title}
                      </p>
                      <GoalPill goal={linkedGoal} />
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      From {formatReadableDate(task.task_date)} · {task.duration_min}m ·{' '}
                      {task.energy_level}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" disabled={isBusy} onClick={() => handleReplanMoveToday(task)}>
                      Move to Today
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => handleReplanBacklog(task)}
                    >
                      Backlog
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-[var(--rose-text)]"
                      disabled={isBusy}
                      onClick={() => handleReplanDrop(task)}
                    >
                      Drop
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {bathAddonEnabled && (
        <section
          aria-label="Bath tracker"
          data-testid="today-bath-tracker"
          className="frosted-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[var(--leaf-text)]">
              <ShowerHead className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-base font-semibold">Bath tracker</h3>
              <p className="text-xs text-[var(--text-muted)]">
                {todayLog.bath_done ? 'Logged for today.' : 'Optional daily check-in from Add-ons.'}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant={todayLog.bath_done ? 'leaf' : 'outline'}
            aria-pressed={Boolean(todayLog.bath_done)}
            onClick={() => updateLog.mutate({ date: today, bath_done: !todayLog.bath_done })}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            {todayLog.bath_done ? 'Done today' : 'Mark bath done'}
          </Button>
        </section>
      )}

      {!hasVisibleMoodOrFocus && (
        <WaterWidget date={today} count={todayLog.water_count} targetGlasses={waterTarget} />
      )}

      {renderOrderedDashboardSections()}

      {/* Plan my day preview */}
      <ResponsiveSheet
        open={Boolean(preview)}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
        title="Plan my day preview"
        description="High-energy tasks sit in the morning. Existing blocks stay untouched."
      >
        {preview && (
          <div className="space-y-4">
            {preview.placements.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                No unscheduled tasks fit into the remaining day window (09:00–21:00).
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {preview.placements.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--text)]">{p.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {p.energy_level} energy · {p.duration_min} min
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {p.start_time}–{p.end_time}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {preview.unplaced.length > 0 && (
              <p className="text-xs text-[var(--text-muted)]">
                {preview.unplaced.length} task{preview.unplaced.length === 1 ? '' : 's'} left
                unscheduled because the day is full.
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setPreview(null)}>
                Cancel
              </Button>
              {preview.placements.length > 0 && (
                <Button onClick={handleApplyPlan} disabled={applySchedule.isPending}>
                  Apply plan
                </Button>
              )}
            </div>
          </div>
        )}
      </ResponsiveSheet>

      {/* Manage 2027 Goals sheet */}
      <ResponsiveSheet
        open={goalsSheetOpen}
        onOpenChange={setGoalsSheetOpen}
        title="2027 Goals"
        description={`Keep up to ${MAX_GOALS_PER_USER} high-level goals. Link tasks to watch progress bars move.`}
      >
        <div className="space-y-5">
          <form onSubmit={handleCreateGoal} className="space-y-3">
            <div>
              <Label htmlFor="goal-title">New goal</Label>
              <Input
                id="goal-title"
                name="goalTitle"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                maxLength={120}
                placeholder="e.g. Run a half marathon"
              />
            </div>

            <div>
              <Label>Color tag</Label>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Goal color">
                {GOAL_COLOR_TOKENS.map((token) => {
                  const style = GOAL_COLOR_STYLES[token];
                  const selected = goalColor === token;
                  return (
                    <button
                      key={token}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={style.label}
                      onClick={() => setGoalColor(token)}
                      className={cn(
                        'inline-flex min-h-11 min-w-11 items-center gap-2 rounded-lg border px-3 text-xs font-semibold cursor-pointer',
                        selected
                          ? 'border-[var(--ring)] bg-[var(--surface-muted)] ring-2 ring-[var(--ring)]/30'
                          : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]',
                      )}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: style.dot }}
                        aria-hidden="true"
                      />
                      {style.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-[var(--text-muted)]">
                {goals.length} of {MAX_GOALS_PER_USER} used
              </span>
              <Button type="submit" disabled={createGoal.isPending}>
                {createGoal.isPending ? 'Adding…' : 'Add goal'}
              </Button>
            </div>
          </form>

          {goals.length > 0 && (
            <div className="space-y-2 border-t border-[var(--border)] pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Your goals
              </p>
              <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {goals.map((goal) => {
                  const style = GOAL_COLOR_STYLES[goal.color_token] || GOAL_COLOR_STYLES.marigold;
                  return (
                    <li
                      key={goal.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: style.dot }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--text)]">
                            {goal.title}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {goal.done_tasks} of {goal.total_tasks} tasks done ({goal.progress_pct}
                            %)
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete goal "${goal.title}"`}
                        disabled={deleteGoal.isPending}
                        onClick={() => handleDeleteGoal(goal.id)}
                      >
                        <Trash2 className="h-4 w-4 text-[var(--text-muted)]" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </ResponsiveSheet>

      {/* Wrap Up Day sheet */}
      <ResponsiveSheet
        open={wrapSheetOpen}
        onOpenChange={setWrapSheetOpen}
        title="Wrap Up Day"
        description={`Close out ${formatReadableDate(today)} with a quick 1-line reflection.`}
      >
        <form onSubmit={handleSaveWrapUp} className="space-y-4">
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-center">
            <div>
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Tasks done</p>
              <p className="font-display text-base font-bold tabular-nums">
                {doneTodayCount}/{todayTasks.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Water</p>
              <p className="font-display text-base font-bold tabular-nums">
                {todayLog.water_count}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Focus</p>
              <p className="font-display text-base font-bold tabular-nums">
                {todayLog.focus_minutes}m
              </p>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <Label htmlFor="wrap-reflection" className="mb-0">
                1-line reflection
              </Label>
              <span className="text-xs tabular-nums text-[var(--text-muted)]">
                {reflectionNote.length}/240
              </span>
            </div>
            <Input
              id="wrap-reflection"
              name="reflectionNote"
              value={reflectionNote}
              onChange={(e) => setReflectionNote(e.target.value)}
              maxLength={240}
              placeholder="One win, lesson, or gratitude from today…"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setWrapSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={updateLog.isPending}>
              {updateLog.isPending ? 'Saving…' : 'Save reflection'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Add habit sheet */}
      <ResponsiveSheet
        open={habitSheetOpen}
        onOpenChange={setHabitSheetOpen}
        title="Add habit"
        description="Build steady daily habits without streak anxiety."
      >
        <form onSubmit={handleCreateHabit} className="space-y-4">
          <div>
            <Label htmlFor="habit-title">Habit name</Label>
            <Input
              id="habit-title"
              name="habitTitle"
              value={habitTitle}
              onChange={(e) => setHabitTitle(e.target.value)}
              maxLength={120}
              placeholder="e.g. Move 20 minutes"
              required
            />
          </div>

          <div>
            <Label htmlFor="habit-target">Weekly target</Label>
            <Select
              id="habit-target"
              value={habitTargetPerWeek}
              onValueChange={setHabitTargetPerWeek}
              options={WEEK_TARGET_OPTIONS}
              aria-label="Weekly target"
            />
          </div>

          {goals.length > 0 && (
            <div>
              <Label htmlFor="habit-goal">Link to 2027 Goal (optional)</Label>
              <Select
                id="habit-goal"
                value={habitGoalId}
                onValueChange={setHabitGoalId}
                options={[
                  { value: NO_GOAL_VALUE, label: 'No linked goal' },
                  ...goals.map((g) => ({ value: g.id, label: g.title })),
                ]}
                aria-label="Linked goal"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setHabitSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createHabit.isPending}>
              {createHabit.isPending ? 'Adding…' : 'Save habit'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* 3-step Sunday Weekly Review drawer/sheet */}
      <ResponsiveSheet
        open={reviewSheetOpen}
        onOpenChange={setReviewSheetOpen}
        title="Weekly Review"
        description={
          weeklyReviewQuery.data?.week_start
            ? `Step ${reviewStep} of 3 · Week of ${formatReadableDate(weeklyReviewQuery.data.week_start)}`
            : `Step ${reviewStep} of 3`
        }
      >
        {weeklyReviewQuery.isLoading ? (
          <p className="py-6 text-sm text-[var(--text-muted)]">Gathering your weekly summary…</p>
        ) : weeklyReviewQuery.isError ? (
          <div className="space-y-3 py-4">
            <p className="text-sm text-[var(--rose-text)]">Could not load weekly summary.</p>
            <Button variant="outline" size="sm" onClick={() => weeklyReviewQuery.refetch()}>
              Retry
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Step progress indicator */}
            <div className="grid grid-cols-3 gap-2" aria-hidden="true">
              {[1, 2, 3].map((step) => (
                <div
                  key={step}
                  className={cn(
                    'h-1.5 rounded-full transition-colors',
                    step <= reviewStep ? 'bg-[#F2A61D]' : 'bg-[var(--surface-muted)]',
                  )}
                />
              ))}
            </div>

            {reviewStep === 1 && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-5 text-center">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Completed Tasks
                </p>
                <p className="mt-2 font-display text-4xl font-bold tabular-nums text-[var(--text)]">
                  {weeklyReviewQuery.data?.task_completion_pct ?? 0}%
                </p>
                <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                  {weeklyReviewQuery.data?.tasks_done ?? 0} of{' '}
                  {weeklyReviewQuery.data?.tasks_total ?? 0} scheduled tasks completed this week.
                </p>
              </div>
            )}

            {reviewStep === 2 && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-5 text-center">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Habit Strength
                </p>
                <p className="mt-2 font-display text-4xl font-bold tabular-nums text-[var(--leaf-text)]">
                  {weeklyReviewQuery.data?.habit_strength_pct ?? 0}%
                </p>
                <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                  Average anti-fragile habit strength across your active habits.
                </p>
              </div>
            )}

            {reviewStep === 3 && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    {formatMonthLabel(weeklyReviewQuery.data?.month || month)} spending snapshot
                  </p>
                  <p className="mt-1 font-display text-3xl font-bold tabular-nums text-[var(--text)]">
                    {formatINR(weeklyReviewQuery.data?.spending_total ?? 0)}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Rupee amounts always stay private and are never shared to Circle.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
                  <div>
                    <Label htmlFor="share-to-circle" className="mb-0 cursor-pointer font-semibold">
                      Share summary to Circle
                    </Label>
                    <p className="text-xs text-[var(--text-muted)]">
                      Opt in to share your task %, habit %, and win note for this week.
                    </p>
                  </div>
                  <Switch
                    id="share-to-circle"
                    checked={shareToCircle}
                    onCheckedChange={setShareToCircle}
                    aria-label="Share summary to Circle"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <Label htmlFor="win-of-the-week" className="mb-0">
                      Win of the Week
                    </Label>
                    <span className="text-xs tabular-nums text-[var(--text-muted)]">
                      {winNote.length}/140
                    </span>
                  </div>
                  <Input
                    id="win-of-the-week"
                    name="winNote"
                    value={winNote}
                    onChange={(e) => setWinNote(e.target.value)}
                    maxLength={140}
                    placeholder="One highlight or win from this week…"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2">
              {reviewStep > 1 ? (
                <Button variant="outline" onClick={() => setReviewStep((s) => Math.max(1, s - 1))}>
                  Back
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setReviewSheetOpen(false)}>
                  Close
                </Button>
              )}

              {reviewStep < 3 ? (
                <Button onClick={() => setReviewStep((s) => Math.min(3, s + 1))}>Next</Button>
              ) : (
                <Button
                  onClick={handleFinishWeeklyReview}
                  disabled={shareToCircleMutation.isPending}
                >
                  {shareToCircleMutation.isPending ? 'Saving…' : 'Finish'}
                </Button>
              )}
            </div>
          </div>
        )}
      </ResponsiveSheet>

      <CloseDayModal
        open={closeDayOpen}
        onClose={() => setCloseDayOpen(false)}
        date={today}
        stats={{
          tasksDone: doneTodayCount,
          tasksTotal: todayTasks.length,
          habitsDone: habitsDoneCount,
          habitsTotal: habits.length,
          focusMinutes: todayLog.focus_minutes || 0,
          waterCount: todayLog.water_count || 0,
          waterTarget,
          spendingTotal: summaryQuery.data?.total ?? 0,
          spendingLabel: `${formatMonthLabel(month)} spending`,
        }}
        reflection={closeReflection}
        onReflectionChange={setCloseReflection}
        onSaveReflection={handleSaveCloseDay}
        saving={updateLog.isPending}
        alreadyWrapped={Boolean(todayLog.wrapped_up_at)}
      />

      <AiPromptBridgeModal
        open={promptOpen}
        onOpenChange={setPromptOpen}
        defaultPresetId="daily_rescue"
        defaultDate={today}
        busyItems={todayTasks}
        existingTasks={todayTasks}
        defaultGoalId={null}
      />
    </div>
  );
}
