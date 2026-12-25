import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, Clock, Sparkles, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { getSkyBand, greetingForBand, monthInTz, todayInTz } from '@life-os/shared';
import {
  useApplySchedule,
  useBoard,
  useBudgets,
  useExpenseSummary,
  useLogs,
  useMoveTaskStatus,
  usePlanDay,
  useTasksList,
  useVision,
} from '../hooks/useQueries.js';
import { Sky } from '../components/Sky.jsx';
import { WaterWidget } from '../components/widgets/WaterWidget.jsx';
import { MoodWidget } from '../components/widgets/MoodWidget.jsx';
import { FocusTimerWidget } from '../components/widgets/FocusTimerWidget.jsx';
import { SpendingWidget } from '../components/widgets/SpendingWidget.jsx';
import { ErrorState, TodaySkeleton } from '../components/states/States.jsx';
import { Button, ResponsiveSheet } from '../components/ui/primitives.jsx';
import { formatReadableDate } from '../lib/utils.js';

export default function Today({ user }) {
  const today = todayInTz(new Date(), 'Asia/Kolkata');
  const month = monthInTz(new Date(), 'Asia/Kolkata');
  const band = getSkyBand(new Date(), 'Asia/Kolkata');
  const greeting = greetingForBand(band);

  const boardQuery = useBoard();
  const tasksQuery = useTasksList({ date: today, q: '', limit: 50 });
  const logsQuery = useLogs({});
  const visionQuery = useVision(2027);
  const summaryQuery = useExpenseSummary(month);
  const budgetsQuery = useBudgets();

  const moveStatus = useMoveTaskStatus();
  const planDay = usePlanDay();
  const applySchedule = useApplySchedule();

  const [preview, setPreview] = useState(null);
  const [undoSnapshot, setUndoSnapshot] = useState(null);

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

  const scheduledTasks = todayTasks.filter((t) => t.start_time);
  const doingNow = boardQuery.data?.columns?.IN_PROGRESS || [];
  const mountain = boardQuery.data?.mountain || { linkedDone: 0, linkedTotal: 0, percent: 0 };
  const logs = logsQuery.data?.logs || [];
  const todayLog = logs.find((l) => l.log_date === today) || {
    water_count: 0,
    mood_pixel: null,
    focus_minutes: 0,
  };
  const anchorQuote = visionQuery.data?.vision?.anchor_quote || '';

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

  return (
    <div className="space-y-6">
      <Sky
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
              <p className="mt-2 max-w-xl text-sm font-medium opacity-90 sm:text-base">
                “{anchorQuote}”
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={handleOpenPlan} disabled={planDay.isPending}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {planDay.isPending ? 'Planning…' : 'Plan my day'}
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
      </Sky>

      {/* Main layout: Timeline + Doing now (max 3) */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="flat-panel rounded-2xl p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">Timeline</h2>
            <Link
              to="/tasks"
              className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              Manage tasks
            </Link>
          </div>

          {scheduledTasks.length === 0 ? (
            <div className="rounded-xl bg-[var(--surface-muted)] px-4 py-8 text-center">
              <Clock className="mx-auto mb-2 h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
              <p className="text-sm font-medium text-[var(--text)]">No time blocks scheduled yet</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Tap “Plan my day” to place open tasks around your energy.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {scheduledTasks.map((task) => {
                const isDone = task.status === 'DONE';
                return (
                  <li key={task.id} className="flex items-center gap-3 py-3">
                    <span className="w-16 shrink-0 text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                      {task.start_time}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-sm font-medium ${
                          isDone ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {task.start_time}–{task.end_time || '—'} · {task.energy_level} energy
                      </p>
                    </div>
                    {!task.on_board && (
                      <Button
                        variant={isDone ? 'leaf' : 'outline'}
                        size="sm"
                        onClick={() =>
                          moveStatus.mutate({ id: task.id, status: isDone ? 'TODO' : 'DONE' })
                        }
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

        <section className="flat-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">Doing now</h2>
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
              {doingNow.map((card) => (
                <li
                  key={card.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5"
                >
                  <p className="text-sm font-semibold text-[var(--text)]">{card.title}</p>
                  <div className="mt-3 flex justify-end">
                    <Button
                      size="sm"
                      variant="leaf"
                      onClick={() => moveStatus.mutate({ id: card.id, status: 'DONE' })}
                    >
                      Mark done
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Habit widgets */}
      <section aria-label="Daily habits" className="grid gap-4 md:grid-cols-3">
        <WaterWidget date={today} count={todayLog.water_count} />
        <MoodWidget date={today} mood={todayLog.mood_pixel} recentLogs={logs} />
        <FocusTimerWidget date={today} focusMinutes={todayLog.focus_minutes} />
      </section>

      {/* Spending snapshot */}
      <SpendingWidget
        month={month}
        summary={summaryQuery.data}
        budgets={budgetsQuery.data?.budgets || []}
      />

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
    </div>
  );
}
