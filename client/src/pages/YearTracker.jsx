import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Flame, Grid3X3, SlidersHorizontal, Sparkles, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import {
  TRACKER_AREA_KEYS,
  TRACKER_DEFAULT_YEAR,
  normalizeTrackerConfig,
  todayInTz,
} from '@life-os/shared';
import {
  useToggleTrackerTick,
  useTrackerMonth,
  useTrackerYear,
  useUpdateTrackerConfig,
} from '../hooks/useTrackerQueries.js';
import { cn } from '../lib/utils.js';
import {
  Button,
  Card,
  Input,
  Label,
  ResponsiveSheet,
  Skeleton,
  Table,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Td,
  Th,
} from '../components/ui/primitives.jsx';
import { AiPromptBridgeModal } from '../components/ai/AiPromptBridgeModal.jsx';
import { ErrorState } from '../components/states/States.jsx';

const MONTHS = [
  { num: 1, short: 'Jan', long: 'January' },
  { num: 2, short: 'Feb', long: 'February' },
  { num: 3, short: 'Mar', long: 'March' },
  { num: 4, short: 'Apr', long: 'April' },
  { num: 5, short: 'May', long: 'May' },
  { num: 6, short: 'Jun', long: 'June' },
  { num: 7, short: 'Jul', long: 'July' },
  { num: 8, short: 'Aug', long: 'August' },
  { num: 9, short: 'Sep', long: 'September' },
  { num: 10, short: 'Oct', long: 'October' },
  { num: 11, short: 'Nov', long: 'November' },
  { num: 12, short: 'Dec', long: 'December' },
];

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const WEEK_HEADER_STYLES = {
  1: 'bg-sky-500/18 dark:bg-sky-400/20 text-[var(--text)]',
  2: 'bg-indigo-500/18 dark:bg-indigo-400/20 text-[var(--text)]',
  3: 'bg-emerald-500/18 dark:bg-emerald-400/20 text-[var(--text)]',
  4: 'bg-amber-500/22 dark:bg-amber-400/22 text-[var(--text)]',
  5: 'bg-rose-500/18 dark:bg-rose-400/20 text-[var(--text)]',
};

const AREA_SURFACE_STYLES = {
  mind: {
    headerBg: 'bg-[#E8928A]/25 dark:bg-[#E8928A]/20',
    accentDot: '#E8928A',
    cellFill: '#D96B61',
  },
  body: {
    headerBg: 'bg-[#F6D26B]/30 dark:bg-[#F6D26B]/20',
    accentDot: '#E2B436',
    cellFill: '#D4A11F',
  },
  career: {
    headerBg: 'bg-[#92D2A0]/28 dark:bg-[#92D2A0]/20',
    accentDot: '#4DA965',
    cellFill: '#2F9E74',
  },
  ai: {
    headerBg: 'bg-[#F4AC70]/28 dark:bg-[#F4AC70]/20',
    accentDot: '#E3883F',
    cellFill: '#D9772B',
  },
};

const GRADE_TONE_CLASSES = {
  gold: 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-500/40',
  blue: 'bg-indigo-500/18 text-indigo-800 dark:text-indigo-200 border-indigo-500/35',
  green: 'bg-emerald-500/18 text-emerald-800 dark:text-emerald-200 border-emerald-500/35',
  sky: 'bg-sky-500/18 text-sky-800 dark:text-sky-200 border-sky-500/35',
  amber: 'bg-[#F2A61D]/20 text-amber-900 dark:text-amber-200 border-[#F2A61D]/45',
  danger: 'bg-[#D6455D]/14 text-[var(--rose-text)] border-[#D6455D]/35',
  neutral: 'bg-[var(--surface-muted)] text-[var(--text-muted)] border-[var(--border)]',
};

const GRADE_LEGEND = [
  { label: 'SUPERHUMAN', range: '150%+', tone: 'gold' },
  { label: 'OVERACHIEVER', range: '101–149%', tone: 'blue' },
  { label: 'TARGET ACHIEVED', range: '100%', tone: 'green' },
  { label: 'STRONG', range: '75–99%', tone: 'sky' },
  { label: 'ON TRACK', range: '≥50% of pace', tone: 'amber' },
  { label: 'YOU NEED TO WORK HARD', range: 'Overall below pace', tone: 'danger' },
  { label: 'YOU NEED TO WORK ON THIS', range: 'Area below pace', tone: 'danger' },
  { label: 'YOU MISSED THE WEEK', range: 'Ended week, 0 ticks', tone: 'danger' },
  { label: 'NOT STARTED', range: 'Future week', tone: 'neutral' },
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getDefaultMonth(todayISO) {
  if (typeof todayISO === 'string' && todayISO.startsWith(`${TRACKER_DEFAULT_YEAR}-`)) {
    const m = Number(todayISO.slice(5, 7));
    if (m >= 1 && m <= 12) return m;
  }
  return 1;
}

function buildDayList(year, month, daysInMonth) {
  const days = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dt = new Date(Date.UTC(year, month - 1, day));
    days.push({
      day,
      dateISO: `${year}-${pad2(month)}-${pad2(day)}`,
      weekday: WEEKDAY_INITIALS[dt.getUTCDay()],
    });
  }
  return days;
}

function isTicked(entries, dateISO, areaKey, habitKey) {
  return Boolean(entries?.[dateISO]?.[areaKey]?.[habitKey]);
}

function isValidHttpsOrEmpty(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return true;
  if (trimmed.length > 500 || /\s/.test(trimmed)) return false;
  try {
    return new URL(trimmed).protocol === 'https:';
  } catch {
    return false;
  }
}

function GradeBadge({ grade, className }) {
  if (!grade) return null;
  const toneClass = GRADE_TONE_CLASSES[grade.tone] || GRADE_TONE_CLASSES.neutral;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase whitespace-nowrap',
        toneClass,
        className,
      )}
    >
      {grade.label}
    </span>
  );
}

function DailyPulseChart({ dailyPulse, monthShort, longestGreenStreak, currentGreenStreak }) {
  const count = dailyPulse.length || 31;
  const maxHabits = 8;
  const greenDays = dailyPulse.filter((d) => d.isGreen).length;

  const width = 620;
  const height = 88;
  const padX = 12;
  const padTop = 10;
  const padBottom = 18;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;
  const barStep = plotW / count;
  const barW = Math.max(6, Math.min(12, barStep * 0.56));
  const thresholdY = padTop + plotH - (5 / maxHabits) * plotH;

  const points = dailyPulse.map((item, idx) => {
    const cx = padX + idx * barStep + barStep / 2;
    const clamped = Math.min(maxHabits, Math.max(0, item.count));
    const cy = padTop + plotH - (clamped / maxHabits) * plotH;
    return { ...item, cx, cy, barH: Math.max(3, (clamped / maxHabits) * plotH) };
  });

  const polylinePoints = points.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ');

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[var(--text)]">Daily Pulse</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Green day at 5+ core habits (Mind, Body &amp; Career)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1 text-xs font-semibold text-[var(--text)]">
            <Flame className="h-3.5 w-3.5 text-[#F2A61D]" aria-hidden="true" />
            Current streak: {currentGreenStreak}d
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1 text-xs font-semibold text-[var(--text)]">
            <Trophy className="h-3.5 w-3.5 text-[#2F9E74]" aria-hidden="true" />
            Best streak: {longestGreenStreak}d
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2F9E74]/35 bg-[#2F9E74]/12 px-3 py-1 text-xs font-semibold text-[var(--leaf-text)]">
            {greenDays}/{count} green
          </span>
        </div>
      </div>

      <div className="mt-3 w-full">
        <svg
          role="img"
          aria-label={`Daily habit pulse for ${monthShort} ${TRACKER_DEFAULT_YEAR}: ${greenDays} green days, current streak ${currentGreenStreak} days, best streak ${longestGreenStreak} days.`}
          viewBox={`0 0 ${width} ${height}`}
          className="h-24 w-full overflow-visible"
        >
          <line
            x1={padX}
            y1={padTop + plotH}
            x2={width - padX}
            y2={padTop + plotH}
            stroke="var(--border)"
            strokeWidth="1"
          />
          <line
            x1={padX}
            y1={thresholdY}
            x2={width - padX}
            y2={thresholdY}
            stroke="#2F9E74"
            strokeOpacity="0.45"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <text
            x={width - padX}
            y={thresholdY - 3}
            textAnchor="end"
            fontSize="9"
            fill="var(--text-muted)"
          >
            5+ green
          </text>

          {points.map((p) => (
            <rect
              key={p.dateISO}
              x={p.cx - barW / 2}
              y={p.count === 0 ? padTop + plotH - 2 : p.cy}
              width={barW}
              height={p.count === 0 ? 2 : p.barH}
              rx={barW / 2}
              fill={p.isGreen ? '#2F9E74' : p.count > 0 ? '#F2A61D' : 'var(--border)'}
              opacity={p.count === 0 ? 0.6 : 0.92}
            >
              <title>
                {monthShort} {p.day}: {p.count} core habit{p.count === 1 ? '' : 's'}
                {p.isGreen ? ' (green day)' : ''}
              </title>
            </rect>
          ))}

          {points.length > 1 && (
            <polyline
              fill="none"
              stroke="var(--text)"
              strokeOpacity="0.24"
              strokeWidth="1.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polylinePoints}
            />
          )}

          {points.map((p) => (
            <circle
              key={`dot-${p.dateISO}`}
              cx={p.cx}
              cy={p.cy}
              r={p.isGreen ? 3 : p.count > 0 ? 2 : 0}
              fill={p.isGreen ? '#1D6E4F' : '#B4760A'}
            />
          ))}

          {[1, 8, 15, 22, 29, count]
            .filter((d, i, arr) => d <= count && arr.indexOf(d) === i)
            .map((d) => {
              const pt = points[d - 1];
              if (!pt) return null;
              return (
                <text
                  key={`lbl-${d}`}
                  x={pt.cx}
                  y={height - 3}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="var(--text-muted)"
                >
                  {d}
                </text>
              );
            })}
        </svg>
      </div>
    </Card>
  );
}

function TrackerSkeleton() {
  return (
    <div className="space-y-5" aria-label="Loading 2027 Tracker">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-11 w-40" />
      </div>
      <Skeleton className="h-12 w-full rounded-xl" />
      <Skeleton className="h-36 w-full rounded-2xl" />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Skeleton className="h-[460px] w-full rounded-2xl" />
        <div className="space-y-4">
          <Skeleton className="h-36 w-full rounded-2xl" />
          <Skeleton className="h-52 w-full rounded-2xl" />
          <Skeleton className="h-52 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

function CustomizeTrackerSheet({ open, onOpenChange, year, config }) {
  const updateConfig = useUpdateTrackerConfig();
  const [draft, setDraft] = useState(() => normalizeTrackerConfig(config));
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (open) {
      setDraft(normalizeTrackerConfig(config));
      setFormError('');
    }
  }, [open, config]);

  function updateHabitField(areaKey, habitKey, field, value) {
    setDraft((prev) => ({
      ...prev,
      [areaKey]: {
        ...prev[areaKey],
        habits: prev[areaKey].habits.map((h) =>
          h.key === habitKey ? { ...h, [field]: value } : h,
        ),
      },
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');

    const payload = {};
    for (const areaKey of TRACKER_AREA_KEYS) {
      const area = draft[areaKey];
      const habits = [];
      for (const h of area.habits) {
        const cleanLabel = String(h.label || '').trim();
        if (!cleanLabel) {
          setFormError(`Please enter a label for every ${area.label} habit.`);
          return;
        }
        const cleanUrl = String(h.url || '').trim();
        if (!isValidHttpsOrEmpty(cleanUrl)) {
          setFormError(`Tool link for "${cleanLabel}" must start with https://`);
          return;
        }

        if (areaKey === 'ai') {
          const targetNum = Math.round(Number(h.monthlyTarget));
          if (!Number.isFinite(targetNum) || targetNum < 1 || targetNum > 10) {
            setFormError(`Monthly target for "${cleanLabel}" must be between 1 and 10.`);
            return;
          }
          habits.push({
            key: h.key,
            label: cleanLabel.slice(0, 80),
            monthlyTarget: targetNum,
            url: cleanUrl,
          });
        } else {
          const targetNum = Math.round(Number(h.weeklyTarget));
          if (!Number.isFinite(targetNum) || targetNum < 1 || targetNum > 7) {
            setFormError(`Weekly target for "${cleanLabel}" must be between 1 and 7.`);
            return;
          }
          habits.push({
            key: h.key,
            label: cleanLabel.slice(0, 80),
            weeklyTarget: targetNum,
            url: cleanUrl,
          });
        }
      }
      payload[areaKey] = { habits };
    }

    try {
      await updateConfig.mutateAsync({ year, config: payload });
      toast.success('Tracker habits updated.');
      onOpenChange(false);
    } catch (err) {
      setFormError(err?.message || 'Could not save tracker settings.');
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Customize 2027 Tracker"
      description="Rename habits, adjust weekly or monthly targets, and add optional HTTPS tool links."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {TRACKER_AREA_KEYS.map((areaKey) => {
          const area = draft[areaKey];
          const isAi = areaKey === 'ai';
          return (
            <div
              key={areaKey}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-display text-sm font-semibold text-[var(--text)]">
                  <span
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: area.color }}
                    aria-hidden="true"
                  />
                  {area.label} ({Math.round(area.weight * 100)}%)
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  {area.capped ? 'Capped at 100%' : 'Uncapped bonus'}
                </span>
              </div>

              <div className="space-y-3">
                {area.habits.map((habit) => {
                  const idPrefix = `tracker-cfg-${areaKey}-${habit.key}`;
                  return (
                    <div
                      key={habit.key}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2.5"
                    >
                      <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_110px]">
                        <div>
                          <Label htmlFor={`${idPrefix}-label`} className="text-xs mb-1">
                            Habit label
                          </Label>
                          <Input
                            id={`${idPrefix}-label`}
                            value={habit.label}
                            maxLength={80}
                            onChange={(e) =>
                              updateHabitField(areaKey, habit.key, 'label', e.target.value)
                            }
                          />
                        </div>
                        <div>
                          <Label htmlFor={`${idPrefix}-target`} className="text-xs mb-1">
                            {isAi ? 'Target / mo' : 'Target / wk'}
                          </Label>
                          <Input
                            id={`${idPrefix}-target`}
                            type="number"
                            min={1}
                            max={isAi ? 10 : 7}
                            step={1}
                            value={isAi ? habit.monthlyTarget : habit.weeklyTarget}
                            onChange={(e) =>
                              updateHabitField(
                                areaKey,
                                habit.key,
                                isAi ? 'monthlyTarget' : 'weeklyTarget',
                                e.target.value,
                              )
                            }
                          />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor={`${idPrefix}-url`} className="text-xs mb-1">
                          Optional tool link (https://)
                        </Label>
                        <Input
                          id={`${idPrefix}-url`}
                          type="url"
                          placeholder="https://..."
                          value={habit.url || ''}
                          maxLength={500}
                          onChange={(e) =>
                            updateHabitField(areaKey, habit.key, 'url', e.target.value)
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {formError && (
          <p role="alert" className="text-xs font-medium text-[var(--rose-text)]">
            {formError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={updateConfig.isPending}>
            {updateConfig.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </ResponsiveSheet>
  );
}

export default function YearTracker() {
  const year = TRACKER_DEFAULT_YEAR;
  const fallbackToday = todayInTz(new Date(), 'Asia/Kolkata');
  const [selectedMonth, setSelectedMonth] = useState(() => getDefaultMonth(fallbackToday));
  const [activeTab, setActiveTab] = useState('month');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);

  const monthQuery = useTrackerMonth(year, selectedMonth);
  const yearQuery = useTrackerYear(year, { enabled: activeTab === 'year' });
  const toggleTick = useToggleTrackerTick();

  const cellRefs = useRef(new Map());

  const monthMeta = MONTHS[selectedMonth - 1] || MONTHS[0];
  const monthData = monthQuery.data;
  const trackerConfig = useMemo(
    () => normalizeTrackerConfig(monthData?.config),
    [monthData?.config],
  );
  const entries = monthData?.entries || {};
  const score = monthData?.score;
  const todayISO = monthData?.today || fallbackToday;

  const habitBusyItems = useMemo(
    () =>
      TRACKER_AREA_KEYS.flatMap((areaKey) => {
        const area = trackerConfig[areaKey];
        return area.habits.map((habit) => ({
          title: `[${area.label}] ${habit.label}`,
          task_date: todayISO,
        }));
      }),
    [trackerConfig, todayISO],
  );

  const days = useMemo(() => {
    const daysInMonth =
      score?.daysInMonth || new Date(Date.UTC(year, selectedMonth, 0)).getUTCDate();
    return buildDayList(year, selectedMonth, daysInMonth);
  }, [year, selectedMonth, score?.daysInMonth]);

  const { orderedRows, rowIndexByKey } = useMemo(() => {
    const rows = [];
    const indexMap = new Map();
    for (const areaKey of TRACKER_AREA_KEYS) {
      const area = trackerConfig[areaKey];
      for (const habit of area.habits) {
        indexMap.set(`${areaKey}-${habit.key}`, rows.length);
        rows.push({ areaKey, habitKey: habit.key });
      }
    }
    return { orderedRows: rows, rowIndexByKey: indexMap };
  }, [trackerConfig]);

  function focusCell(rowIdx, colIdx) {
    const el = cellRefs.current.get(`${rowIdx}-${colIdx}`);
    if (el) el.focus();
  }

  function handleCellToggle(dateISO, areaKey, habitKey, nextDone) {
    toggleTick.mutate({
      entry_date: dateISO,
      area_key: areaKey,
      habit_key: habitKey,
      done: nextDone,
    });
  }

  function handleCellKeyDown(e, { dateISO, areaKey, habitKey, isDone, rowIdx, colIdx }) {
    if (e.key === '1') {
      e.preventDefault();
      if (!isDone) handleCellToggle(dateISO, areaKey, habitKey, true);
      return;
    }
    if (e.key === '0' || e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (isDone) handleCellToggle(dateISO, areaKey, habitKey, false);
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusCell(rowIdx, Math.min(days.length - 1, colIdx + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusCell(rowIdx, Math.max(0, colIdx - 1));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusCell(Math.min(orderedRows.length - 1, rowIdx + 1), colIdx);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusCell(Math.max(0, rowIdx - 1), colIdx);
    }
  }

  function handleJumpToMonth(monthNum) {
    setSelectedMonth(monthNum);
    setActiveTab('month');
  }

  if (monthQuery.isLoading && !monthData) {
    return <TrackerSkeleton />;
  }

  if (monthQuery.isError && !monthData) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl font-bold text-[var(--text)]">2027 Tracker</h1>
        <ErrorState
          message={monthQuery.error?.message || 'Could not load your 2027 scorecard.'}
          onRetry={() => monthQuery.refetch()}
        />
      </div>
    );
  }

  const weeks = score?.weeks || [];
  const areasScore = score?.areas || {};
  const yearScore = yearQuery.data?.score;
  const overallPct = score?.overallPct ?? 0;

  return (
    <div className="space-y-5 min-w-0">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-2 text-[var(--text)]">
            <Grid3X3 className="h-7 w-7 text-[#F2A61D]" aria-hidden="true" />
            2027 Tracker
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-muted)]">
            Weighted daily habit scorecard · Mind 20% · Body 20% · Career 50% · AI 10%
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setPromptOpen(true)}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            AI Prompt
          </Button>
          <Button variant="secondary" onClick={() => setCustomizeOpen(true)}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Customize
          </Button>
        </div>
      </div>

      {/* View Toggle Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList aria-label="Tracker view">
            <TabsTrigger value="month">Month Grid</TabsTrigger>
            <TabsTrigger value="year">2027 Year View</TabsTrigger>
          </TabsList>

          {activeTab === 'month' && (
            <p className="text-xs text-[var(--text-muted)]">
              Click or tap to toggle · Keys:{' '}
              <kbd className="rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px]">
                1
              </kbd>{' '}
              tick,{' '}
              <kbd className="rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px]">
                0
              </kbd>{' '}
              /{' '}
              <kbd className="rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px]">
                Del
              </kbd>{' '}
              untick
            </p>
          )}
        </div>

        {/* MONTH GRID TAB */}
        <TabsContent value="month" className="space-y-5 focus-visible:outline-none">
          {/* Month Switcher */}
          <nav aria-label="Select month" className="flex flex-wrap gap-1.5">
            {MONTHS.map((m) => {
              const active = m.num === selectedMonth;
              return (
                <button
                  key={m.num}
                  type="button"
                  onClick={() => setSelectedMonth(m.num)}
                  aria-pressed={active}
                  aria-label={`${m.long} ${year}`}
                  className={cn(
                    'min-h-11 min-w-11 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer',
                    active
                      ? 'border-[#DF9614] bg-[#F2A61D] text-[#14213d]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)]',
                  )}
                >
                  {m.short}
                </button>
              );
            })}
          </nav>

          {/* Daily Pulse Sparkline */}
          <DailyPulseChart
            dailyPulse={score?.dailyPulse || []}
            monthShort={monthMeta.short}
            longestGreenStreak={score?.longestGreenStreak ?? 0}
            currentGreenStreak={score?.currentGreenStreak ?? 0}
          />

          {/* Main Grid + Scorecard Layout */}
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px] min-w-0">
            {/* Dot Grid Matrix Card */}
            <Card className="min-w-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
                <h2 className="font-display text-lg font-semibold text-[var(--text)]">
                  {monthMeta.long} {year}
                </h2>
                <span className="text-xs text-[var(--text-muted)]">
                  {score?.totalTicks ?? 0} ticks logged · scroll grid sideways on smaller screens
                </span>
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-max min-w-full border-collapse text-sm">
                  <thead>
                    {/* Week Blocks Row */}
                    <tr>
                      <th
                        scope="col"
                        className="sticky left-0 z-20 min-w-[152px] max-w-[168px] sm:min-w-[196px] sm:max-w-[220px] border-b border-r border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
                      >
                        Habit
                      </th>
                      {weeks.map((wk) => (
                        <th
                          key={wk.weekIndex}
                          colSpan={wk.dayCount}
                          scope="colgroup"
                          className={cn(
                            'border-b border-l border-[var(--border)] px-1 py-1.5 text-center text-[11px] font-bold uppercase tracking-wide',
                            WEEK_HEADER_STYLES[wk.weekIndex] || WEEK_HEADER_STYLES[5],
                          )}
                        >
                          W{wk.weekIndex} · {wk.startDay}–{wk.endDay}
                        </th>
                      ))}
                    </tr>

                    {/* Day Numbers & Weekday Initials */}
                    <tr>
                      <th
                        scope="col"
                        className="sticky left-0 z-20 border-b border-r border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-left text-[11px] font-medium text-[var(--text-muted)]"
                      >
                        Area &amp; target
                      </th>
                      {days.map((d) => {
                        const isToday = d.dateISO === todayISO;
                        return (
                          <th
                            key={d.dateISO}
                            scope="col"
                            className={cn(
                              'w-11 min-w-11 border-b border-l border-[var(--border)]/70 py-1.5 text-center font-medium tabular-nums',
                              isToday
                                ? 'bg-[#F2A61D]/25 text-[var(--text)] font-bold'
                                : 'bg-[var(--surface-muted)]/60 text-[var(--text-muted)]',
                            )}
                          >
                            <div className="text-[11px] leading-tight text-[var(--text)]">
                              {d.day}
                            </div>
                            <div className="text-[10px] leading-tight">{d.weekday}</div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody>
                    {TRACKER_AREA_KEYS.map((areaKey) => {
                      const areaCfg = trackerConfig[areaKey];
                      const areaScore = areasScore[areaKey];
                      const areaStyle = AREA_SURFACE_STYLES[areaKey];

                      return (
                        <Fragment key={areaKey}>
                          {/* Area Tint Header */}
                          <tr>
                            <th
                              scope="row"
                              className={cn(
                                'sticky left-0 z-10 border-b border-r border-[var(--border)] px-3 py-2 text-left text-xs font-bold tracking-wide text-[var(--text)]',
                                areaStyle.headerBg,
                              )}
                              style={{ backgroundImage: 'none' }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span>
                                  {areaCfg.label} {Math.round(areaCfg.weight * 100)}%
                                </span>
                                <span className="tabular-nums">{areaScore?.pct ?? 0}%</span>
                              </div>
                            </th>
                            <td
                              colSpan={days.length}
                              className={cn(
                                'border-b border-[var(--border)] px-3 py-1.5 text-left text-[11px] font-medium text-[var(--text-muted)]',
                                areaStyle.headerBg,
                              )}
                            >
                              <div className="flex items-center gap-2">
                                <span>
                                  {areaScore?.ticks ?? 0} ticks
                                  {areaCfg.capped ? ' · capped at 100%' : ' · bonus uncapped'}
                                </span>
                                <GradeBadge grade={areaScore?.grade} />
                              </div>
                            </td>
                          </tr>

                          {/* Habit Rows */}
                          {areaCfg.habits.map((habit) => {
                            const rowIdx = rowIndexByKey.get(`${areaKey}-${habit.key}`) ?? 0;
                            const habitScore = areaScore?.habits?.find((h) => h.key === habit.key);
                            const targetLabel =
                              areaKey === 'ai'
                                ? `${habit.monthlyTarget}/mo`
                                : `${habit.weeklyTarget}/wk`;

                            return (
                              <tr key={`${areaKey}-${habit.key}`} className="group">
                                <th
                                  scope="row"
                                  className="sticky left-0 z-10 min-w-[152px] max-w-[168px] sm:min-w-[196px] sm:max-w-[220px] border-b border-r border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-left align-middle font-normal group-hover:bg-[var(--surface-muted)]/60"
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="truncate text-xs font-semibold text-[var(--text)]">
                                      {habit.label}
                                    </span>
                                    {habit.url && (
                                      <a
                                        href={habit.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label={`Open ${habit.label} link`}
                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
                                      >
                                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                      </a>
                                    )}
                                  </div>
                                  <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)] tabular-nums">
                                    <span>Target {targetLabel}</span>
                                    <span>
                                      {habitScore?.ticks ?? 0} · {habitScore?.pct ?? 0}%
                                    </span>
                                  </div>
                                </th>

                                {days.map((d, colIdx) => {
                                  const done = isTicked(entries, d.dateISO, areaKey, habit.key);
                                  const isToday = d.dateISO === todayISO;
                                  const refKey = `${rowIdx}-${colIdx}`;

                                  return (
                                    <td
                                      key={d.dateISO}
                                      className={cn(
                                        'border-b border-l border-[var(--border)]/60 p-0 text-center align-middle',
                                        isToday && 'bg-[#F2A61D]/10',
                                      )}
                                    >
                                      <button
                                        ref={(node) => {
                                          if (node) cellRefs.current.set(refKey, node);
                                          else cellRefs.current.delete(refKey);
                                        }}
                                        type="button"
                                        aria-label={`${habit.label} on ${d.dateISO}`}
                                        aria-pressed={done}
                                        onClick={() =>
                                          handleCellToggle(d.dateISO, areaKey, habit.key, !done)
                                        }
                                        onKeyDown={(e) =>
                                          handleCellKeyDown(e, {
                                            dateISO: d.dateISO,
                                            areaKey,
                                            habitKey: habit.key,
                                            isDone: done,
                                            rowIdx,
                                            colIdx,
                                          })
                                        }
                                        className={cn(
                                          'flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-none text-base transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:z-10 relative',
                                          done
                                            ? 'hover:brightness-95'
                                            : 'hover:bg-[var(--surface-muted)]',
                                        )}
                                      >
                                        {done ? (
                                          <span
                                            aria-hidden="true"
                                            className="leading-none text-lg"
                                            style={{ color: areaStyle.cellFill }}
                                          >
                                            ●
                                          </span>
                                        ) : (
                                          <span
                                            aria-hidden="true"
                                            className="h-3.5 w-3.5 rounded-full border border-[var(--border)] bg-transparent"
                                          />
                                        )}
                                      </button>
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Right / Below Scorecard Panel */}
            <aside aria-label="Monthly scorecard" className="space-y-4 min-w-0">
              {/* Overall Score Card */}
              <Card className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Overall Score
                  </h2>
                  <Sparkles className="h-4 w-4 text-[#F2A61D]" aria-hidden="true" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-5xl font-bold tracking-tight tabular-nums text-[var(--text)]">
                    {overallPct}%
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">
                    {monthMeta.short} {year}
                  </span>
                </div>
                <div>
                  <GradeBadge grade={score?.overallGrade} className="px-2.5 py-1 text-[11px]" />
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${Math.min(100, Math.max(0, overallPct))}%`,
                      backgroundColor:
                        overallPct >= 100
                          ? '#2F9E74'
                          : overallPct >= 75
                            ? '#38BDF8'
                            : overallPct > 0
                              ? '#F2A61D'
                              : '#D6455D',
                    }}
                  />
                </div>
              </Card>

              {/* By Area Table */}
              <Card className="overflow-hidden">
                <div className="border-b border-[var(--border)] px-4 py-3">
                  <h2 className="font-display text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    By Area
                  </h2>
                </div>
                <div className="divide-y divide-[var(--border)]">
                  {TRACKER_AREA_KEYS.map((areaKey) => {
                    const area = areasScore[areaKey];
                    const cfg = trackerConfig[areaKey];
                    const style = AREA_SURFACE_STYLES[areaKey];
                    return (
                      <div
                        key={areaKey}
                        className="flex items-start justify-between gap-2 px-4 py-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: style.accentDot }}
                              aria-hidden="true"
                            />
                            <span className="text-xs font-bold tracking-wide text-[var(--text)]">
                              {cfg.label}
                            </span>
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {Math.round(cfg.weight * 100)}%
                            </span>
                          </div>
                          <GradeBadge grade={area?.grade} />
                        </div>
                        <span className="font-display text-lg font-bold tabular-nums text-[var(--text)] shrink-0">
                          {area?.pct ?? 0}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </Card>

              {/* Week by Week Breakdown */}
              <Card className="overflow-hidden">
                <div className="border-b border-[var(--border)] px-4 py-3">
                  <h2 className="font-display text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Week by Week
                  </h2>
                </div>
                <div className="divide-y divide-[var(--border)]">
                  {weeks.map((wk) => (
                    <div
                      key={wk.weekIndex}
                      className="flex items-start justify-between gap-2 px-4 py-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-bold tracking-wide text-[var(--text)]">
                          WEEK {wk.weekIndex}{' '}
                          <span className="font-medium text-[var(--text-muted)]">
                            {monthMeta.short} {wk.startDay}–{wk.endDay}
                          </span>
                        </p>
                        <GradeBadge grade={wk.grade} />
                      </div>
                      <span className="font-display text-lg font-bold tabular-nums text-[var(--text)] shrink-0">
                        {wk.pct}%
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </aside>
          </div>
        </TabsContent>

        {/* 2027 YEAR VIEW TAB */}
        <TabsContent value="year" className="space-y-5 focus-visible:outline-none">
          {yearQuery.isLoading && !yearScore ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-28 w-full rounded-2xl" />
                ))}
              </div>
              <Skeleton className="h-96 w-full rounded-2xl" />
            </div>
          ) : yearQuery.isError && !yearScore ? (
            <ErrorState
              message={yearQuery.error?.message || 'Could not load 2027 year summary.'}
              onRetry={() => yearQuery.refetch()}
            />
          ) : (
            <>
              {/* YEAR SCORE Summary Cards */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <Card className="p-4 space-y-2 border-[#F2A61D]/45">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    Year Score
                  </p>
                  <p className="font-display text-4xl font-bold tabular-nums text-[var(--text)]">
                    {yearScore?.overallPct ?? 0}%
                  </p>
                  <GradeBadge grade={yearScore?.overallGrade} />
                </Card>

                {TRACKER_AREA_KEYS.map((areaKey) => {
                  const area = yearScore?.areas?.[areaKey];
                  const style = AREA_SURFACE_STYLES[areaKey];
                  return (
                    <Card key={areaKey} className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: style.accentDot }}
                            aria-hidden="true"
                          />
                          {area?.label || areaKey.toUpperCase()}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {Math.round((area?.weight ?? 0) * 100)}%
                        </span>
                      </div>
                      <p className="font-display text-3xl font-bold tabular-nums text-[var(--text)]">
                        {area?.pct ?? 0}%
                      </p>
                      <GradeBadge grade={area?.grade} />
                    </Card>
                  );
                })}
              </div>

              {/* 12-Month Matrix */}
              <Card className="overflow-hidden">
                <div className="border-b border-[var(--border)] px-4 py-3">
                  <h2 className="font-display text-lg font-semibold text-[var(--text)]">
                    2027 Year Matrix
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Click any month to open its daily dot grid.
                  </p>
                </div>

                <Table>
                  <thead>
                    <tr>
                      <Th>Month</Th>
                      <Th className="text-right">MIND</Th>
                      <Th className="text-right">BODY</Th>
                      <Th className="text-right">CAREER</Th>
                      <Th className="text-right">AI</Th>
                      <Th className="text-right">TOTAL</Th>
                      <Th>Grade</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {(yearScore?.months || []).map((mScore) => {
                      const mMeta = MONTHS[mScore.month - 1];
                      return (
                        <tr
                          key={mScore.month}
                          className="hover:bg-[var(--surface-muted)]/60 transition-colors"
                        >
                          <Td className="py-1.5">
                            <button
                              type="button"
                              onClick={() => handleJumpToMonth(mScore.month)}
                              className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 font-semibold text-[var(--text)] hover:text-[#DF9614] cursor-pointer"
                            >
                              <span>{mMeta?.long || `Month ${mScore.month}`}</span>
                            </button>
                          </Td>
                          <Td className="text-right tabular-nums">
                            {mScore.areas?.mind?.pct ?? 0}%
                          </Td>
                          <Td className="text-right tabular-nums">
                            {mScore.areas?.body?.pct ?? 0}%
                          </Td>
                          <Td className="text-right tabular-nums">
                            {mScore.areas?.career?.pct ?? 0}%
                          </Td>
                          <Td className="text-right tabular-nums">{mScore.areas?.ai?.pct ?? 0}%</Td>
                          <Td className="text-right font-display font-bold tabular-nums text-[var(--text)]">
                            {mScore.overallPct}%
                          </Td>
                          <Td>
                            <GradeBadge grade={mScore.overallGrade} />
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              </Card>

              {/* Grade Tier Legend */}
              <Card className="p-4 sm:p-5 space-y-3">
                <h2 className="font-display text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Scorecard Grade Legend
                </h2>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {GRADE_LEGEND.map((tier) => (
                    <div
                      key={tier.label}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 px-3 py-2"
                    >
                      <GradeBadge grade={{ label: tier.label, tone: tier.tone }} />
                      <span className="text-xs text-[var(--text-muted)] text-right">
                        {tier.range}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </>
          )}
        </TabsContent>
      </Tabs>

      <CustomizeTrackerSheet
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        year={year}
        config={trackerConfig}
      />

      <AiPromptBridgeModal
        open={promptOpen}
        onOpenChange={setPromptOpen}
        defaultPresetId="habit_stack"
        defaultDate={todayISO}
        busyItems={habitBusyItems}
        existingTasks={[]}
        defaultGoalId={null}
      />
    </div>
  );
}
