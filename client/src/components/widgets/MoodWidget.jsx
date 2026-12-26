import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { MOOD_OPTIONS } from '../../lib/constants.js';
import { useUpdateLog } from '../../hooks/useQueries.js';
import { cn } from '../../lib/utils.js';

export function MoodWidget({ date, mood = null, recentLogs = [] }) {
  const updateLog = useUpdateLog();
  const [showFullStrip, setShowFullStrip] = useState(false);

  function pick(value) {
    updateLog.mutate({ date, mood_pixel: value });
  }

  const displayedLogs = showFullStrip ? recentLogs.slice(-31) : recentLogs.slice(-14);

  return (
    <div
      id="today-mood-card"
      className="flat-panel flex flex-col justify-between rounded-2xl p-5 min-h-[168px]"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowFullStrip((v) => !v)}
          aria-expanded={showFullStrip}
          className="group inline-flex min-h-11 items-center gap-2 text-left font-display text-base font-semibold text-[var(--text)] underline-offset-4 hover:underline cursor-pointer"
        >
          <span>Mood pixel</span>
          <ArrowRight
            className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </button>
        <span className="text-xs text-[var(--text-muted)]">
          {mood ? MOOD_OPTIONS.find((m) => m.value === mood)?.label : 'Pick today'}
        </span>
      </div>

      <div className="my-3 flex items-center justify-between gap-2">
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
                'flex h-11 flex-1 flex-col items-center justify-center rounded-lg border transition-transform duration-150 cursor-pointer',
                active
                  ? 'border-[var(--text)] ring-2 ring-[var(--text)]'
                  : 'border-[var(--border)] hover:opacity-90',
              )}
              style={{ backgroundColor: opt.color }}
              title={opt.label}
            >
              <span className="sr-only">{opt.label}</span>
            </button>
          );
        })}
      </div>

      {/* Compact pixel strip for recent days */}
      <div className="flex items-center gap-1.5" aria-label="Recent mood pixels">
        <span className="mr-1 text-xs text-[var(--text-muted)]">Month</span>
        <div className="flex flex-wrap gap-1">
          {displayedLogs.map((log) => {
            const color = MOOD_OPTIONS.find((m) => m.value === log.mood_pixel)?.color;
            return (
              <span
                key={log.log_date}
                title={`${log.log_date}: ${log.mood_pixel || 'none'}`}
                className="h-3.5 w-3.5 rounded-sm border border-[var(--border)]"
                style={{ backgroundColor: color || 'var(--surface-muted)' }}
              />
            );
          })}
          {displayedLogs.length === 0 && (
            <span className="text-xs text-[var(--text-muted)]">One pixel per day</span>
          )}
        </div>
      </div>
    </div>
  );
}
