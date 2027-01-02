import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Moon,
  Pill,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  PLANNER_DAY_NAMES,
  addDaysToDateString,
  computePlannerDayScore,
} from '@life-os/shared';
import {
  usePlannerDaily,
  usePlannerPixels,
  useSortBrainDump,
  useUpdatePlannerDaily,
  useUpdatePlannerPrefs,
} from '../../hooks/usePlannerQueries.js';
import { playPlannerChime } from '../../lib/plannerSound.js';

const MOOD_SCALE = [
  { value: 1, pixel: 'rough', label: 'Rough', emoji: '😣' },
  { value: 2, pixel: 'low', label: 'Low', emoji: '😔' },
  { value: 3, pixel: 'calm', label: 'Calm', emoji: '😌' },
  { value: 4, pixel: 'good', label: 'Good', emoji: '🙂' },
  { value: 5, pixel: 'great', label: 'Great', emoji: '✨' },
];

function pixelToMoodValue(pixel) {
  if (pixel === 'peak' || pixel === 'great') return 5;
  if (pixel === 'good') return 4;
  if (pixel === 'calm') return 3;
  if (pixel === 'low') return 2;
  if (pixel === 'rough') return 1;
  return null;
}

function daysBetweenISO(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

function scoreColor(score) {
  if (score <= 0) return 'rgba(148,163,184,0.16)';
  if (score <= 2) return 'rgba(244,114,182,0.34)';
  if (score <= 4) return 'rgba(250,204,21,0.55)';
  if (score <= 6) return 'rgba(56,189,248,0.72)';
  return 'rgba(74,222,128,0.9)';
}

function PlannerYearPixels({ year = 2027, today }) {
  const { data } = usePlannerPixels(year);
  const pixels = useMemo(() => data?.pixels || {}, [data?.pixels]);

  const months = useMemo(() => {
    const out = [];
    for (let m = 0; m < 12; m += 1) {
      const daysInMonth = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
      const label = new Date(Date.UTC(year, m, 1)).toLocaleString('en-US', {
        month: 'short',
        timeZone: 'UTC',
      });
      const days = [];
      for (let d = 1; d <= daysInMonth; d += 1) {
        const iso = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        days.push({ iso, score: pixels[iso] || 0 });
      }
      out.push({ label, days });
    }
    return out;
  }, [pixels, year]);

  const loggedDays = Object.values(pixels).filter((s) => s > 0).length;

  return (
    <div className="pw-glass p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">Year in Pixels · {year}</h3>
          <p className="pw-muted text-xs">{loggedDays} glowing days logged (0–7 daily habits)</p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] pw-muted">
          <span>Rest</span>
          {[0, 2, 4, 6, 7].map((s) => (
            <span
              key={s}
              className="inline-block h-3 w-3 rounded-[3px]"
              style={{ backgroundColor: scoreColor(s) }}
            />
          ))}
          <span>Glow</span>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[540px] grid-cols-12 gap-1.5">
          {months.map((m) => (
            <div key={m.label} className="flex flex-col gap-1">
              <span className="pw-muted text-[10px] font-medium">{m.label}</span>
              <div className="grid grid-cols-2 gap-[3px] sm:grid-cols-3">
                {m.days.map((d) => {
                  const isToday = d.iso === today;
                  return (
                    <span
                      key={d.iso}
                      title={`${d.iso}: ${d.score}/7`}
                      className={`h-2.5 w-full rounded-[2px] transition-transform hover:scale-125 ${
                        isToday ? 'ring-1 ring-white' : ''
                      }`}
                      style={{ backgroundColor: scoreColor(d.score) }}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PlannerHome({ bootstrap, soundEnabled, onNavigateTab }) {
  const prefs = bootstrap?.preferences || {};
  const today = bootstrap?.today || '2027-01-01';
  const entry = bootstrap?.todayEntry || {};
  const log = bootstrap?.todayLog || {};
  const updatePrefs = useUpdatePlannerPrefs();

  const [wordFrom, setWordFrom] = useState(prefs.word_from || 'Hustle');
  const [wordTo, setWordTo] = useState(prefs.word_to || 'Ease');
  const [editingWord, setEditingWord] = useState(false);

  useEffect(() => {
    setWordFrom(prefs.word_from || 'Hustle');
    setWordTo(prefs.word_to || 'Ease');
  }, [prefs.word_from, prefs.word_to]);

  const dayOfYear = Math.max(1, daysBetweenISO('2027-01-01', today) + 1);
  const daysLeft2027 = daysBetweenISO(today, '2027-12-31');
  const countdownLabel =
    today < '2027-01-01'
      ? `${daysBetweenISO(today, '2027-01-01')} days until 2027`
      : daysLeft2027 >= 0
        ? `Day ${dayOfYear} of 365 · ${daysLeft2027} left`
        : '2027 complete';

  const todayScore = computePlannerDayScore({
    waterCount: log.water_count || 0,
    sleepHours: entry.sleep_hours ?? null,
    steps: entry.steps || 0,
    readingPages: entry.reading_pages || 0,
    supplements: entry.supplements,
    calmHabits: entry.calm_habits,
  });
  const glowPct = Math.round((todayScore / 7) * 100);

  function saveWords(e) {
    e.preventDefault();
    const from = wordFrom.trim() || 'Hustle';
    const to = wordTo.trim() || 'Ease';
    updatePrefs.mutate({ word_from: from, word_to: to });
    playPlannerChime(soundEnabled, 'done');
    setEditingWord(false);
  }

  return (
    <div className="space-y-4">
      <div className="pw-glass p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="pw-muted text-xs font-medium uppercase tracking-wider">{countdownLabel}</p>
            <h2 className="font-display text-2xl font-bold sm:text-3xl">Your 2027 Soft Command Center</h2>
            <p className="pw-muted text-sm">
              Daily water and mood sync automatically with your main Today check-in.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('today')}
            className="pw-btn flex min-h-10 items-center gap-2 px-4 py-2 text-sm cursor-pointer"
          >
            Open Today <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-[var(--pw-border)] bg-[var(--pw-glass-strong)] p-4">
          {!editingWord ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-lg font-semibold sm:text-xl">
                <span className="pw-muted line-through decoration-2">{prefs.word_from || 'Hustle'}</span>
                <ArrowRight className="h-5 w-5" style={{ color: 'var(--pw-accent)' }} aria-hidden="true" />
                <span>{prefs.word_to || 'Ease'}</span>
              </div>
              <button
                type="button"
                onClick={() => setEditingWord(true)}
                className="pw-ghost min-h-9 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                Edit 2026 → 2027 word
              </button>
            </div>
          ) : (
            <form onSubmit={saveWords} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={wordFrom}
                onChange={(e) => setWordFrom(e.target.value)}
                maxLength={40}
                placeholder="Releasing..."
                className="pw-input min-h-10 flex-1 min-w-[120px] px-3 text-sm"
                aria-label="2026 word to leave behind"
              />
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              <input
                type="text"
                value={wordTo}
                onChange={(e) => setWordTo(e.target.value)}
                maxLength={40}
                placeholder="Calling in..."
                className="pw-input min-h-10 flex-1 min-w-[120px] px-3 text-sm"
                aria-label="2027 word to step into"
              />
              <button type="submit" className="pw-btn min-h-10 px-4 text-sm cursor-pointer">
                Save
              </button>
              <button
                type="button"
                onClick={() => setEditingWord(false)}
                className="pw-ghost min-h-10 px-3 text-sm cursor-pointer"
              >
                Cancel
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="pw-glass p-4">
          <div className="flex items-center justify-between pw-muted text-xs">
            <span>Today Glow</span>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold">{glowPct}%</p>
          <p className="pw-muted text-xs">{todayScore} / 7 habits lit</p>
        </div>

        <div className="pw-glass p-4">
          <div className="flex items-center justify-between pw-muted text-xs">
            <span>Posting Streak</span>
            <Flame className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold">{bootstrap?.postingStreak || 0}d</p>
          <p className="pw-muted text-xs">{entry.posted ? 'Posted today' : 'Log today to keep'}</p>
        </div>

        <div className="pw-glass p-4">
          <div className="flex items-center justify-between pw-muted text-xs">
            <span>Week Gym</span>
            <Dumbbell className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold">{bootstrap?.weekGymCount || 0} / 4</p>
          <p className="pw-muted text-xs">Day off: {PLANNER_DAY_NAMES[prefs.day_off ?? 6]}</p>
        </div>

        <div className="pw-glass p-4">
          <div className="flex items-center justify-between pw-muted text-xs">
            <span>Life Wheel</span>
            <Moon className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold">{bootstrap?.wheel?.average ?? 0}</p>
          <p className="pw-muted text-xs">Average across 8 areas</p>
        </div>
      </div>

      <PlannerYearPixels year={2027} today={today} />
    </div>
  );
}

export function PlannerToday({ bootstrap, soundEnabled }) {
  const today = bootstrap?.today || '2027-01-01';
  const prefs = bootstrap?.preferences || {};
  const entry = bootstrap?.todayEntry || {};
  const todayLog = bootstrap?.todayLog || {};

  const fromDate = addDaysToDateString(today, -6);
  const { data: dailyHistory } = usePlannerDaily(fromDate, today);
  const updateDaily = useUpdatePlannerDaily();
  const updatePrefs = useUpdatePlannerPrefs();
  const sortBrainDump = useSortBrainDump();

  const [oneLine, setOneLine] = useState(entry.one_line || '');
  const [brainDump, setBrainDump] = useState('');
  const [sortSummary, setSortSummary] = useState('');
  const [myThree, setMyThree] = useState(() => {
    const base = Array.isArray(entry.my_three) ? entry.my_three : [];
    return [0, 1, 2].map((i) => base[i] || { text: '', done: false });
  });

  useEffect(() => {
    setOneLine(entry.one_line || '');
  }, [entry.one_line]);

  useEffect(() => {
    const base = Array.isArray(entry.my_three) ? entry.my_three : [];
    setMyThree([0, 1, 2].map((i) => base[i] || { text: '', done: false }));
  }, [entry.my_three]);

  const waterCount = Number(todayLog.water_count || 0);
  const currentMoodValue = pixelToMoodValue(todayLog.mood_pixel);
  const energy = entry.energy ?? null;
  const sleepHours = entry.sleep_hours !== null && entry.sleep_hours !== undefined ? Number(entry.sleep_hours) : 7.5;
  const supplements = entry.supplements || { iron: false, c: false, pro: false };
  const calmHabits = entry.calm_habits || { nophone: false, journal: false, date: false };
  const steps = Number(entry.steps || 0);
  const readingPages = Number(entry.reading_pages || 0);
  const posted = Boolean(entry.posted);
  const weekGymCount = Number(bootstrap?.weekGymCount || 0);
  const streak = Number(bootstrap?.postingStreak || 0);

  const sleepBars = useMemo(() => {
    const map = new Map((dailyHistory?.entries || []).map((r) => [r.entry_date, Number(r.sleep_hours)]));
    const list = [];
    for (let i = 6; i >= 0; i -= 1) {
      const iso = addDaysToDateString(today, -i);
      const val = map.has(iso) && Number.isFinite(map.get(iso)) ? map.get(iso) : 0;
      list.push({ iso, hours: val, label: iso.slice(5) });
    }
    return list;
  }, [dailyHistory?.entries, today]);

  const avgSleep = useMemo(() => {
    const logged = sleepBars.filter((b) => b.hours > 0);
    if (logged.length === 0) return null;
    return (logged.reduce((s, b) => s + b.hours, 0) / logged.length).toFixed(1);
  }, [sleepBars]);

  function patchToday(payload, soundKind = 'tap') {
    playPlannerChime(soundEnabled, soundKind);
    updateDaily.mutate({ date: today, ...payload });
  }

  function handleSaveMyThree(next) {
    setMyThree(next);
    const trimmed = next.filter((item) => item.text.trim().length > 0);
    patchToday({ my_three: trimmed });
  }

  function handleSaveOneLine() {
    patchToday({ one_line: oneLine }, 'done');
  }

  async function handleSortBrainDump(e) {
    e.preventDefault();
    if (!brainDump.trim()) return;
    try {
      const res = await sortBrainDump.mutateAsync({ text: brainDump.trim() });
      playPlannerChime(soundEnabled, 'done');
      setBrainDump('');
      setSortSummary(
        `Sorted: ${res.createdBlocks?.length || 0} time block(s), ${res.addedThree?.length || 0} into My 3, ${res.addedLater?.length || 0} to Later.`,
      );
    } catch {
      setSortSummary('Could not sort brain dump right now. Please try again.');
    }
  }

  const milestones = [1, 3, 7, 14, 30];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Water — synced to daily_logs */}
        <div className="pw-glass p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Droplets className="h-5 w-5" style={{ color: 'var(--pw-accent)' }} aria-hidden="true" />
              <h3 className="font-semibold">Water</h3>
            </div>
            <span className="text-sm font-semibold">{waterCount} / 8 glasses</span>
          </div>
          <p className="pw-muted mt-1 text-xs">Synced directly with Today check-in</p>
          <div className="mt-3 grid grid-cols-8 gap-1.5">
            {Array.from({ length: 8 }, (_, idx) => {
              const target = idx + 1;
              const filled = waterCount >= target;
              return (
                <button
                  key={target}
                  type="button"
                  onClick={() => patchToday({ water_count: filled && waterCount === target ? target - 1 : target })}
                  aria-label={`Set water to ${target} glasses`}
                  className={`flex h-10 items-center justify-center rounded-lg border text-xs font-semibold transition cursor-pointer ${
                    filled
                      ? 'border-transparent bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                      : 'border-[var(--pw-border)] bg-[var(--pw-glass)] pw-muted'
                  }`}
                >
                  {target}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mood & Energy — mood synced to daily_logs */}
        <div className="pw-glass p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Mood & Energy</h3>
            <span className="pw-muted text-xs">Mood synced to daily log</span>
          </div>
          <div className="mt-3 grid grid-cols-5 gap-1.5">
            {MOOD_SCALE.map((m) => {
              const active = currentMoodValue === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => patchToday({ mood_pixel: active ? '' : m.pixel })}
                  className={`flex min-h-12 flex-col items-center justify-center rounded-lg border px-1 py-1.5 text-xs transition cursor-pointer ${
                    active
                      ? 'border-transparent bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                      : 'border-[var(--pw-border)] bg-[var(--pw-glass)]'
                  }`}
                >
                  <span className="text-base" aria-hidden="true">{m.emoji}</span>
                  <span className="text-[11px] font-medium">{m.label}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="pw-muted text-xs">Energy</span>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => patchToday({ energy: energy === lv ? null : lv })}
                  className={`h-8 w-8 rounded-lg border text-xs font-semibold cursor-pointer ${
                    energy === lv
                      ? 'border-transparent bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                      : 'border-[var(--pw-border)] bg-[var(--pw-glass)]'
                  }`}
                >
                  {lv}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sleep dial / range + 7-night bars */}
        <div className="pw-glass p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Moon className="h-5 w-5" style={{ color: 'var(--pw-accent)' }} aria-hidden="true" />
              <h3 className="font-semibold">Sleep</h3>
            </div>
            <span className="text-sm font-semibold">{sleepHours}h · goal 7.5h</span>
          </div>
          <input
            type="range"
            min="0"
            max="12"
            step="0.25"
            value={sleepHours}
            onChange={(e) => patchToday({ sleep_hours: Number(e.target.value) })}
            className="mt-3 w-full accent-[var(--pw-accent)]"
            aria-label="Sleep hours"
          />
          <div className="mt-3 grid grid-cols-7 gap-1.5 items-end h-16">
            {sleepBars.map((b) => (
              <div key={b.iso} className="flex flex-col items-center gap-1">
                <div
                  className="w-full rounded-t-sm"
                  style={{
                    height: `${Math.max(4, Math.min(44, (b.hours / 10) * 44))}px`,
                    backgroundColor: b.hours >= 7.5 ? 'var(--pw-accent)' : 'rgba(255,255,255,0.28)',
                  }}
                  title={`${b.iso}: ${b.hours}h`}
                />
                <span className="pw-muted text-[9px]">{b.label}</span>
              </div>
            ))}
          </div>
          <p className="pw-muted mt-2 text-xs">
            7-night average: {avgSleep ? `${avgSleep}h` : 'Log a night to start your trend'}
          </p>
        </div>

        {/* Supplements & Calm Habits */}
        <div className="pw-glass p-4 sm:p-5 space-y-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Pill className="h-4 w-4" style={{ color: 'var(--pw-accent)' }} aria-hidden="true" />
              <h3 className="font-semibold">Supplements</h3>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { key: 'iron', label: 'Iron' },
                { key: 'c', label: 'Vitamin C' },
                { key: 'pro', label: 'Probiotic' },
              ].map((s) => {
                const active = Boolean(supplements[s.key]);
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => patchToday({ supplements: { [s.key]: !active } }, active ? 'tap' : 'done')}
                    className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium cursor-pointer ${
                      active
                        ? 'border-transparent bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                        : 'border-[var(--pw-border)] bg-[var(--pw-glass)]'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="font-semibold mb-2">Calm Habits</h3>
            <div className="grid grid-cols-3 gap-2">
              {[
                { key: 'nophone', label: 'No phone AM' },
                { key: 'journal', label: 'Journal' },
                { key: 'date', label: 'Unplugged date' },
              ].map((c) => {
                const active = Boolean(calmHabits[c.key]);
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => patchToday({ calm_habits: { [c.key]: !active } }, active ? 'tap' : 'done')}
                    className={`flex min-h-10 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-medium cursor-pointer ${
                      active
                        ? 'border-transparent bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                        : 'border-[var(--pw-border)] bg-[var(--pw-glass)]'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span className="truncate">{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Steps & Reading */}
        <div className="pw-glass p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Footprints className="h-4 w-4" style={{ color: 'var(--pw-accent)' }} aria-hidden="true" />
                <span className="font-semibold">Steps</span>
              </div>
              <span className="text-sm font-semibold">{steps.toLocaleString()} / 10,000</span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => patchToday({ steps: Math.max(0, steps - 1000) })}
                className="pw-ghost min-h-9 flex-1 text-xs font-semibold cursor-pointer"
              >
                -1,000
              </button>
              <button
                type="button"
                onClick={() => patchToday({ steps: Math.min(100000, steps + 1000) })}
                className="pw-btn min-h-9 flex-1 text-xs cursor-pointer"
              >
                +1,000
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4" style={{ color: 'var(--pw-accent)' }} aria-hidden="true" />
                <span className="font-semibold">Reading</span>
              </div>
              <span className="text-sm font-semibold">{readingPages} / 20 pages</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => patchToday({ reading_pages: Math.max(0, readingPages - 1) })}
                className="pw-ghost min-h-9 px-3 text-xs font-semibold cursor-pointer"
              >
                -1
              </button>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.min(100, readingPages)}
                onChange={(e) => patchToday({ reading_pages: Number(e.target.value) })}
                className="flex-1 accent-[var(--pw-accent)]"
                aria-label="Reading pages"
              />
              <button
                type="button"
                onClick={() => patchToday({ reading_pages: readingPages + 5 })}
                className="pw-btn min-h-9 px-3 text-xs cursor-pointer"
              >
                +5
              </button>
            </div>
          </div>
        </div>

        {/* Posting streak + Week Gym + Day Off */}
        <div className="pw-glass p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold">Posting Streak · {streak}d</h3>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {milestones.map((m) => (
                  <span
                    key={m}
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      streak >= m
                        ? 'bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                        : 'border border-[var(--pw-border)] pw-muted'
                    }`}
                  >
                    {m}d
                  </span>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => patchToday({ posted: !posted }, posted ? 'tap' : 'done')}
              className={posted ? 'pw-btn min-h-10 px-4 text-xs cursor-pointer' : 'pw-ghost min-h-10 px-4 text-xs font-semibold cursor-pointer'}
            >
              {posted ? 'Posted ✓' : 'Mark posted'}
            </button>
          </div>

          <div className="border-t border-[var(--pw-border)] pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Gym this week: {weekGymCount} / 4</span>
              <button
                type="button"
                onClick={() => patchToday({ gym_done: !entry.gym_done }, entry.gym_done ? 'tap' : 'done')}
                className={entry.gym_done ? 'pw-btn min-h-8 px-3 text-xs cursor-pointer' : 'pw-ghost min-h-8 px-3 text-xs cursor-pointer'}
              >
                {entry.gym_done ? 'Done today ✓' : 'Log today'}
              </button>
            </div>
            <div className="flex gap-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className={`flex h-9 flex-1 items-center justify-center rounded-lg border ${
                    weekGymCount >= n
                      ? 'border-transparent bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                      : 'border-[var(--pw-border)] bg-[var(--pw-glass)] pw-muted'
                  }`}
                >
                  <Dumbbell className="h-4 w-4" aria-hidden="true" />
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1 pt-1">
              <span className="pw-muted mr-1 text-xs">Day off:</span>
              {PLANNER_DAY_NAMES.map((day, idx) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => updatePrefs.mutate({ day_off: idx })}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    (prefs.day_off ?? 6) === idx
                      ? 'bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                      : 'border border-[var(--pw-border)] pw-muted'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* My 3 for today & One line a day */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="pw-glass p-4 sm:p-5 space-y-3">
          <h3 className="font-semibold">My 3 for Today</h3>
          <div className="space-y-2">
            {myThree.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = myThree.map((x, i) => (i === idx ? { ...x, done: !x.done } : x));
                    handleSaveMyThree(next);
                  }}
                  aria-label={`Toggle priority ${idx + 1}`}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border cursor-pointer ${
                    item.done
                      ? 'border-transparent bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                      : 'border-[var(--pw-border)] bg-[var(--pw-glass)]'
                  }`}
                >
                  {item.done && <Check className="h-4 w-4" aria-hidden="true" />}
                </button>
                <input
                  type="text"
                  value={item.text}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMyThree((prev) => prev.map((x, i) => (i === idx ? { ...x, text: val } : x)));
                  }}
                  onBlur={() => handleSaveMyThree(myThree)}
                  placeholder={`Priority #${idx + 1}`}
                  maxLength={160}
                  className={`pw-input min-h-9 flex-1 px-3 text-sm ${item.done ? 'line-through opacity-70' : ''}`}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="pw-glass p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">One Line a Day</h3>
            <span className="pw-muted text-xs">Auto-ticks journal habit</span>
          </div>
          <textarea
            value={oneLine}
            onChange={(e) => setOneLine(e.target.value)}
            maxLength={280}
            rows={3}
            placeholder="One moment, win, or feeling worth remembering..."
            className="pw-input w-full p-3 text-sm"
          />
          <button
            type="button"
            onClick={handleSaveOneLine}
            className="pw-btn min-h-9 px-4 text-xs cursor-pointer"
          >
            Save line
          </button>
        </div>
      </div>

      {/* Clear your head brain-dump sorter */}
      <form onSubmit={handleSortBrainDump} className="pw-glass p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Wand2 className="h-5 w-5" style={{ color: 'var(--pw-accent)' }} aria-hidden="true" />
          <div>
            <h3 className="font-semibold">Clear your head</h3>
            <p className="pw-muted text-xs">
              One thought per line. Lines with days/times (e.g. &ldquo;Gym Tue 7am&rdquo; or &ldquo;Every Mon review&rdquo;) become week blocks; others fill My 3 or Later.
            </p>
          </div>
        </div>
        <textarea
          value={brainDump}
          onChange={(e) => setBrainDump(e.target.value)}
          rows={3}
          placeholder={'Gym Tue Thu 7am\nCall mum tomorrow 6pm\nBook dentist'}
          className="pw-input w-full p-3 text-sm"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="submit"
            disabled={sortBrainDump.isPending || !brainDump.trim()}
            className="pw-btn min-h-10 px-4 text-sm disabled:opacity-50 cursor-pointer"
          >
            {sortBrainDump.isPending ? 'Sorting...' : 'Sort into week & My 3'}
          </button>
          {sortSummary && <p className="pw-muted text-xs">{sortSummary}</p>}
        </div>
      </form>
    </div>
  );
}
