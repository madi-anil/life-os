import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Check, CheckCircle2, Grid3X3, MoonStar, Sparkles, Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  MOOD_PIXELS,
  TRACKER_AREA_KEYS,
  normalizeTrackerConfig,
  shiftDays,
  todayInTz,
} from '@life-os/shared';
import { alarmAudio } from '../lib/alarmAudio.js';
import { useCircleVault } from '../hooks/useCircleVault.jsx';
import { useCreateTask, useHabits, useLogs, useTasksList } from '../hooks/useQueries.js';
import { useToggleTrackerTick, useTrackerMonth } from '../hooks/useTrackerQueries.js';
import { Button, Card, Input, Skeleton } from '../components/ui/primitives.jsx';

export default function EveningWrapUp() {
  const { vaultState, updateVault } = useCircleVault();
  const todayISO = todayInTz(new Date(), 'Asia/Kolkata');
  const tomorrowISO = shiftDays(todayISO, 1);
  const history = vaultState.eveningWrapUps || [];
  const existing = history.find((w) => w.date === todayISO);

  const tasksQuery = useTasksList({ date: todayISO, limit: 50 });
  const habitsQuery = useHabits();
  const logsQuery = useLogs({ from: todayISO, to: todayISO });
  const createTask = useCreateTask();

  const trackerYear = Number(todayISO.slice(0, 4));
  const trackerMonth = Number(todayISO.slice(5, 7));
  const trackerQuery = useTrackerMonth(trackerYear, trackerMonth);
  const toggleTrackerTick = useToggleTrackerTick();
  const trackerConfig = useMemo(
    () => normalizeTrackerConfig(trackerQuery.data?.config),
    [trackerQuery.data?.config],
  );
  const trackerTodayEntries = useMemo(
    () => trackerQuery.data?.entries?.[todayISO] || {},
    [trackerQuery.data?.entries, todayISO],
  );
  const trackerDoneCount = useMemo(() => {
    let count = 0;
    for (const areaKey of TRACKER_AREA_KEYS) {
      for (const h of trackerConfig[areaKey].habits) {
        if (trackerTodayEntries?.[areaKey]?.[h.key]) count += 1;
      }
    }
    return count;
  }, [trackerConfig, trackerTodayEntries]);
  const trackerTotalCount = useMemo(
    () => TRACKER_AREA_KEYS.reduce((sum, key) => sum + trackerConfig[key].habits.length, 0),
    [trackerConfig],
  );

  const {
    completedTodayTitles,
    completedTasksCount,
    habitsDoneToday,
    totalHabits,
    focusMinutesToday,
    waterGlassesToday,
  } = useMemo(() => {
    const liveTasks = tasksQuery.data?.pages?.flatMap((p) => p.tasks || []) || [];
    const vaultTasks = vaultState.tasks || [];

    const completedTasksById = new Map();
    for (const t of liveTasks) {
      if (t?.id && t.status === 'DONE') {
        completedTasksById.set(t.id, t.title || '');
      }
    }
    for (const t of vaultTasks) {
      if (t?.id && t.completed && t.dueDate === todayISO && !completedTasksById.has(t.id)) {
        completedTasksById.set(t.id, t.title || '');
      }
    }

    const seenTitles = new Set();
    const titles = [];
    for (const rawTitle of completedTasksById.values()) {
      const clean = rawTitle.trim();
      if (clean && !seenTitles.has(clean)) {
        seenTitles.add(clean);
        titles.push(clean);
      }
    }

    const liveHabits = habitsQuery.data?.habits || [];
    const vaultHabits = vaultState.habits || [];
    const habitsById = new Map();
    for (const h of liveHabits) {
      if (h?.id) {
        habitsById.set(h.id, h.today_status === 'DONE');
      }
    }
    for (const h of vaultHabits) {
      if (h?.id && !habitsById.has(h.id)) {
        habitsById.set(
          h.id,
          Array.isArray(h.completedDates) && h.completedDates.includes(todayISO),
        );
      }
    }
    let doneHabits = 0;
    for (const isDone of habitsById.values()) {
      if (isDone) doneHabits += 1;
    }

    const todayLog = logsQuery.data?.logs?.find((l) => l.log_date === todayISO);
    const vaultFocusMinutes = (vaultState.focusSessions || [])
      .filter((s) => (s.endedAt || '').slice(0, 10) === todayISO)
      .reduce((sum, s) => sum + (Number(s.durationMinutes) || 0), 0);
    const vaultWaterGlasses =
      (vaultState.healthLogs || []).find((l) => l.date === todayISO)?.waterGlasses ?? 0;

    return {
      completedTodayTitles: titles,
      completedTasksCount: completedTasksById.size,
      habitsDoneToday: doneHabits,
      totalHabits: habitsById.size,
      focusMinutesToday: todayLog?.focus_minutes ?? vaultFocusMinutes,
      waterGlassesToday: todayLog?.water_count ?? vaultWaterGlasses,
    };
  }, [
    tasksQuery.data,
    habitsQuery.data,
    logsQuery.data,
    vaultState.tasks,
    vaultState.habits,
    vaultState.focusSessions,
    vaultState.healthLogs,
    todayISO,
  ]);

  const [winsText, setWinsText] = useState(() =>
    existing?.wins?.length ? existing.wins.join('\n') : '',
  );
  const [winsDirty, setWinsDirty] = useState(false);
  const [tomorrowFocus, setTomorrowFocus] = useState(existing?.tomorrowFocus || '');
  const [autoAddTomorrow, setAutoAddTomorrow] = useState(!existing);
  const [reflection, setReflection] = useState(existing?.reflection || '');
  const [mood, setMood] = useState(existing?.mood || 'good');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!existing && !winsDirty && completedTodayTitles.length > 0) {
      setWinsText(completedTodayTitles.join('\n'));
    }
  }, [existing, winsDirty, completedTodayTitles]);

  async function handleSave(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const wins = winsText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);
      const trimmedTomorrowFocus = tomorrowFocus.trim().slice(0, 140);
      const shouldAddTomorrowTask = autoAddTomorrow && Boolean(trimmedTomorrowFocus);
      const taskId = shouldAddTomorrowTask ? crypto.randomUUID() : null;

      const entry = {
        date: todayISO,
        wins,
        tomorrowFocus: trimmedTomorrowFocus,
        reflection: reflection.trim().slice(0, 600),
        mood,
        updatedAt: new Date().toISOString(),
      };

      updateVault((prev) => {
        const rest = (prev.eveningWrapUps || []).filter((w) => w.date !== todayISO);
        const nextTasks =
          shouldAddTomorrowTask && taskId
            ? (prev.tasks || []).some((t) => t.id === taskId)
              ? prev.tasks || []
              : [
                  ...(prev.tasks || []),
                  {
                    id: taskId,
                    title: trimmedTomorrowFocus,
                    dueDate: tomorrowISO,
                    column: 'todo',
                    priority: 'high',
                    completed: false,
                    createdAt: new Date().toISOString(),
                  },
                ]
            : prev.tasks || [];
        return {
          ...prev,
          eveningWrapUps: [entry, ...rest].slice(0, 366),
          tasks: nextTasks,
        };
      });

      alarmAudio.preview('calm_ceg', vaultState.prefs?.alarmVolume ?? 0.6);

      let taskApiFailed = false;
      if (shouldAddTomorrowTask && taskId) {
        try {
          await createTask.mutateAsync({
            id: taskId,
            title: trimmedTomorrowFocus,
            on_board: false,
            task_date: tomorrowISO,
            duration_min: 30,
            energy_level: 'medium',
          });
        } catch (err) {
          taskApiFailed = true;
          toast.error(
            err?.message || 'Wrap-up saved, but could not sync tomorrow’s task to server.',
          );
        }
        setAutoAddTomorrow(false);
      }

      if (!taskApiFailed) {
        toast.success(
          shouldAddTomorrowTask
            ? `Evening Wrap-Up saved and added focus to ${tomorrowISO} tasks.`
            : 'Evening Wrap-Up saved.',
        );
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-2">
            <MoonStar className="h-7 w-7 text-[#F2A61D]" aria-hidden="true" />
            Evening Wrap-Up
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Close {todayISO} calmly, name tomorrow’s #1 focus, and save one reflection.
          </p>
        </div>
        <span
          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
            existing
              ? 'border-[#2F9E74]/40 bg-[#2F9E74]/15 text-[var(--leaf-text)]'
              : 'border-[#F2A61D]/40 bg-[#F2A61D]/15 text-[var(--text)]'
          }`}
        >
          {existing ? 'Saved today' : 'Open check-in'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Tasks Done</p>
          <p className="mt-1 font-display text-2xl font-bold text-[var(--text)]">
            {completedTasksCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Habits Checked</p>
          <p className="mt-1 font-display text-2xl font-bold text-[var(--text)]">
            {habitsDoneToday}/{totalHabits}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Focus Time</p>
          <p className="mt-1 font-display text-2xl font-bold text-[var(--text)]">
            {focusMinutesToday}m
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Water Glasses</p>
          <p className="mt-1 font-display text-2xl font-bold text-[var(--text)]">
            {waterGlassesToday}
          </p>
        </Card>
      </div>

      <Card className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold flex items-center gap-2 text-[var(--text)]">
              <Grid3X3 className="h-4.5 w-4.5 text-[#F2A61D]" aria-hidden="true" />
              2027 Tracker Quick-Tick
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Check off {todayISO} before sleep ({trackerDoneCount}/{trackerTotalCount} ticked)
            </p>
          </div>
          <Link
            to="/tracker"
            className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs font-semibold text-[var(--text)] hover:opacity-90"
          >
            Open Tracker
          </Link>
        </div>

        {trackerQuery.isLoading && !trackerQuery.data ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-11 w-full rounded-xl" />
            ))}
          </div>
        ) : trackerQuery.isError && !trackerQuery.data ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-2 text-xs text-[var(--text-muted)]">
            <span>Could not load today’s tracker habits.</span>
            <Button variant="secondary" size="sm" onClick={() => trackerQuery.refetch()}>
              Retry
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {TRACKER_AREA_KEYS.map((areaKey) => {
              const area = trackerConfig[areaKey];
              return (
                <div key={areaKey} className="space-y-1.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: area.color }}
                      aria-hidden="true"
                    />
                    {area.label} ({Math.round(area.weight * 100)}%)
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {area.habits.map((habit) => {
                      const done = Boolean(trackerTodayEntries?.[areaKey]?.[habit.key]);
                      return (
                        <button
                          key={`${areaKey}-${habit.key}`}
                          type="button"
                          aria-pressed={done}
                          aria-label={`${habit.label} on ${todayISO}`}
                          onClick={() =>
                            toggleTrackerTick.mutate({
                              entry_date: todayISO,
                              area_key: areaKey,
                              habit_key: habit.key,
                              done: !done,
                            })
                          }
                          className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                            done
                              ? 'border-[#2F9E74]/50 bg-[#2F9E74]/15 text-[var(--text)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)]'
                          }`}
                        >
                          <span className="truncate">{habit.label}</span>
                          <span
                            aria-hidden="true"
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              done
                                ? 'border-[#2F9E74] bg-[#2F9E74] text-white'
                                : 'border-[var(--border)]'
                            }`}
                          >
                            {done && <Check className="h-3.5 w-3.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="wrapup-wins"
              className="mb-1 block text-xs font-semibold text-[var(--text-muted)]"
            >
              Today’s Wins (one per line)
            </label>
            <textarea
              id="wrapup-wins"
              rows={3}
              value={winsText}
              onChange={(e) => {
                setWinsDirty(true);
                setWinsText(e.target.value);
              }}
              placeholder="One win per line (auto-filled from today’s completed tasks)…"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--text)]"
            />
          </div>

          <div>
            <span className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              Evening Mood
            </span>
            <div className="flex flex-wrap gap-2">
              {MOOD_PIXELS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                    mood === m
                      ? 'border-[#F2A61D] bg-[#F2A61D]/15 text-[var(--text)]'
                      : 'border-[var(--border)] text-[var(--text-muted)]'
                  }`}
                >
                  {m.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="wrapup-tomorrow-focus"
              className="mb-1 block text-xs font-semibold text-[var(--text-muted)]"
            >
              Tomorrow’s #1 Focus ({tomorrowISO})
            </label>
            <Input
              id="wrapup-tomorrow-focus"
              value={tomorrowFocus}
              onChange={(e) => setTomorrowFocus(e.target.value)}
              placeholder={`What single outcome makes ${tomorrowISO} a win?`}
              maxLength={140}
            />
            <label
              htmlFor="wrapup-auto-add-tomorrow"
              className="flex items-center gap-2.5 pt-1 text-xs font-medium text-[var(--text)] cursor-pointer select-none"
            >
              <input
                id="wrapup-auto-add-tomorrow"
                type="checkbox"
                checked={autoAddTomorrow}
                onChange={(e) => setAutoAddTomorrow(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--border)] accent-[#2F9E74] cursor-pointer"
              />
              <span>Auto-add to tomorrow's tasks ({tomorrowISO})</span>
            </label>
          </div>

          <div>
            <label
              htmlFor="wrapup-reflection"
              className="mb-1 block text-xs font-semibold text-[var(--text-muted)]"
            >
              One-line Reflection
            </label>
            <Input
              id="wrapup-reflection"
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              placeholder="What did today teach you?"
              maxLength={600}
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              onClick={() => alarmAudio.preview('calm_ceg', vaultState.prefs?.alarmVolume ?? 0.65)}
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Play Calm Chime
            </Button>
            <Button type="submit" disabled={saving}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Save Evening Wrap-Up
            </Button>
          </div>
        </form>
      </Card>

      {history.length > 0 && (
        <Card className="p-5 space-y-3">
          <h2 className="font-display text-lg font-semibold">Recent Wrap-Ups</h2>
          <ul className="space-y-2">
            {history.slice(0, 5).map((item) => (
              <li
                key={item.date}
                className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                    {item.date}
                  </span>
                  <span className="text-xs capitalize text-[var(--text-muted)]">
                    {item.mood?.replace('_', ' ') || 'logged'}
                  </span>
                </div>
                {item.tomorrowFocus && (
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Next focus: {item.tomorrowFocus}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
