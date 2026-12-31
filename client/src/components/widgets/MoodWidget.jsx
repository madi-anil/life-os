import { useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { monthDateBounds, monthInTz } from '@life-os/shared';
import { MOOD_OPTIONS } from '../../lib/constants.js';
import { useUpdateLog } from '../../hooks/useQueries.js';
import { emitMood } from '../../lib/moodSignal.js';
import { cn } from '../../lib/utils.js';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function buildMonthCells(monthStr, logsByDate) {
  const { start, end } = monthDateBounds(monthStr);
  const [y, m] = monthStr.split('-').map(Number);
  const lastDay = Number(end.slice(-2));
  const firstDt = new Date(Date.UTC(y, m - 1, 1));
  const offset = (firstDt.getUTCDay() + 6) % 7;

  const cells = [];
  for (let i = 0; i < offset; i += 1) {
    cells.push({ empty: true, key: `pad-${i}` });
  }
  for (let day = 1; day <= lastDay; day += 1) {
    const dateKey = `${start.slice(0, 8)}${String(day).padStart(2, '0')}`;
    cells.push({
      empty: false,
      key: dateKey,
      day,
      mood: logsByDate.get(dateKey) || null,
    });
  }
  return cells;
}

export function MoodWidget({ date, mood = null, recentLogs = [] }) {
  const updateLog = useUpdateLog();
  const [monthGridOpen, setMonthGridOpen] = useState(false);

  const month = useMemo(() => (date ? date.slice(0, 7) : monthInTz()), [date]);
  const logsByDate = useMemo(() => {
    const map = new Map();
    for (const log of recentLogs) {
      if (log?.log_date && log?.mood_pixel) {
        map.set(log.log_date, log.mood_pixel);
      }
    }
    return map;
  }, [recentLogs]);

  const monthCells = useMemo(() => buildMonthCells(month, logsByDate), [month, logsByDate]);
  const selectedOpt = mood ? MOOD_OPTIONS.find((m) => m.value === mood) : null;

  useEffect(() => {
    emitMood(mood);
  }, [mood]);

  function pick(value) {
    updateLog.mutate({ date, mood_pixel: value });
  }

  return (
    <div
      id="today-mood-card"
      className="frosted-card flex min-h-[168px] flex-col justify-between rounded-2xl p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMonthGridOpen((v) => !v)}
          aria-expanded={monthGridOpen}
          className="group inline-flex min-h-11 items-center gap-2 text-left font-display text-base font-semibold text-[var(--text)] underline-offset-4 hover:underline cursor-pointer"
        >
          <span>Mood pixel</span>
          <ArrowRight
            className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </button>
        <span className="text-xs font-medium text-[var(--text-muted)]">
          {selectedOpt ? `${selectedOpt.emoji} ${selectedOpt.label}` : 'Pick today'}
        </span>
      </div>

      <div className="my-2.5 grid grid-cols-3 gap-1.5" role="group" aria-label="Today mood scale">
        {MOOD_OPTIONS.map((opt) => {
          const active = mood === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => pick(opt.value)}
              aria-label={`Mood: ${opt.label}`}
              aria-pressed={active}
              className={cn(
                'mood-pixel-btn flex min-h-11 items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-[11px] font-semibold transition-all duration-150 cursor-pointer',
                active
                  ? 'mood-pixel-active border-[var(--text)] ring-2 ring-[var(--ring)]'
                  : 'border-[var(--border)] opacity-90 hover:opacity-100',
              )}
              style={{ backgroundColor: opt.color, color: opt.ink }}
              title={`${opt.emoji} ${opt.label}`}
            >
              <span aria-hidden="true">{opt.emoji}</span>
              <span className="truncate">{opt.label}</span>
            </button>
          );
        })}
      </div>

      <div className="pt-1">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMonthGridOpen((v) => !v)}
            aria-expanded={monthGridOpen}
            className={cn(
              'inline-flex min-h-9 items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors cursor-pointer',
              monthGridOpen
                ? 'border-[var(--ring)] bg-[var(--surface-muted)] text-[var(--text)]'
                : 'border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]',
            )}
          >
            <span aria-hidden="true">🗓️</span>
            <span>Month</span>
          </button>

          {!monthGridOpen && (
            <div className="flex flex-wrap justify-end gap-1" aria-label="Recent mood pixels">
              {recentLogs.slice(-10).map((log) => {
                const opt = MOOD_OPTIONS.find((m) => m.value === log.mood_pixel);
                return (
                  <span
                    key={log.log_date}
                    title={`${log.log_date}: ${opt ? `${opt.emoji} ${opt.label}` : 'none'}`}
                    className="h-3.5 w-3.5 rounded-sm border border-[var(--border)]"
                    style={{ backgroundColor: opt?.color || 'var(--surface-muted)' }}
                  />
                );
              })}
              {recentLogs.length === 0 && (
                <span className="text-xs text-[var(--text-muted)]">One pixel per day</span>
              )}
            </div>
          )}
        </div>

        {monthGridOpen && (
          <div className="mt-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-2.5">
            <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[var(--text-muted)]">
              {WEEKDAYS.map((w, idx) => (
                <span key={`${w}-${idx}`}>{w}</span>
              ))}
            </div>
            <div
              className="grid grid-cols-7 gap-1"
              aria-label={`Mood pixels for ${month}`}
              data-testid="mood-month-grid"
            >
              {monthCells.map((cell) => {
                if (cell.empty) {
                  return <span key={cell.key} className="h-5 w-full" aria-hidden="true" />;
                }
                const opt = cell.mood ? MOOD_OPTIONS.find((m) => m.value === cell.mood) : null;
                const isToday = cell.key === date;
                return (
                  <span
                    key={cell.key}
                    title={`${cell.key}: ${opt ? `${opt.emoji} ${opt.label}` : 'No log'}`}
                    className={cn(
                      'flex h-5 w-full items-center justify-center rounded-sm border text-[9px] font-semibold tabular-nums',
                      isToday
                        ? 'border-[var(--ring)] ring-1 ring-[var(--ring)]'
                        : 'border-[var(--border)]',
                    )}
                    style={{
                      backgroundColor: opt ? opt.color : 'var(--surface)',
                      color: opt ? opt.ink : 'var(--text-muted)',
                    }}
                  >
                    {opt ? opt.emoji : cell.day}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
