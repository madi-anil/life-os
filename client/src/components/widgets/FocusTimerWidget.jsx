import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Music2, Pause, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../ui/primitives.jsx';
import { useUpdateLog } from '../../hooks/useQueries.js';
import { getReminderPrefs, playAlarmChime, showBrowserNotification } from '../../lib/reminders.js';
import { SOUNDSCAPE_PRESETS, soundscape } from '../../lib/soundscape.js';

const TOTAL_SECONDS = 25 * 60;

function formatTimer(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FocusTimerWidget({ date, focusMinutes = 0 }) {
  const [mode, setMode] = useState('pomodoro'); // 'pomodoro' | 'stopwatch'
  const [running, setRunning] = useState(false);
  const [accumulatedMs, setAccumulatedMs] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [activeSound, setActiveSound] = useState(() => soundscape.getActivePreset());
  const [soundVolume, setSoundVolume] = useState(() => soundscape.getVolume());
  const isQaMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('qa') === '1';

  const updateLog = useUpdateLog();
  const mutateRef = useRef(updateLog.mutate);

  useEffect(() => {
    mutateRef.current = updateLog.mutate;
  }, [updateLog.mutate]);

  useEffect(() => {
    if (!running || startedAtMs === null) return undefined;
    let completed = false;

    const tick = () => {
      const totalMs = accumulatedMs + (Date.now() - startedAtMs);
      if (mode === 'pomodoro') {
        const elapsed = Math.floor(totalMs / 1000);
        if (elapsed >= TOTAL_SECONDS) {
          if (completed) return;
          completed = true;
          clearInterval(id);
          setRunning(false);
          setStartedAtMs(null);
          setAccumulatedMs(0);
          setElapsedSeconds(0);
          const prefs = getReminderPrefs();
          if (prefs.enabled && prefs.focusEnabled) {
            if (prefs.soundEnabled) {
              playAlarmChime();
            }
            if (prefs.browserNotifications) {
              showBrowserNotification({
                title: 'Focus sprint complete',
                body: 'Nice work — 25 minutes logged to Today.',
                tag: 'life-os-focus',
              });
            }
          }
          mutateRef.current(
            { date, focus_delta: 25 },
            { onSuccess: () => toast.success('Focus session complete (+25 min)') },
          );
          return;
        }
        setElapsedSeconds(elapsed);
      } else {
        setElapsedSeconds(Math.floor(totalMs / 1000));
      }
    };

    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [running, startedAtMs, accumulatedMs, mode, date]);

  function handleSwitchMode(nextMode) {
    if (nextMode === mode) return;
    setRunning(false);
    setStartedAtMs(null);
    setAccumulatedMs(0);
    setElapsedSeconds(0);
    setMode(nextMode);
  }

  function handleToggleRun() {
    if (running) {
      const delta = startedAtMs !== null ? Date.now() - startedAtMs : 0;
      const nextAccumulated = accumulatedMs + delta;
      setAccumulatedMs(nextAccumulated);
      setStartedAtMs(null);
      setRunning(false);
      setElapsedSeconds(Math.floor(nextAccumulated / 1000));
    } else {
      setStartedAtMs(Date.now());
      setRunning(true);
    }
  }

  function handleReset() {
    setRunning(false);
    setStartedAtMs(null);
    setAccumulatedMs(0);
    setElapsedSeconds(0);
  }

  function handleStopwatchStopAndLog() {
    const delta = running && startedAtMs !== null ? Date.now() - startedAtMs : 0;
    const totalMs = accumulatedMs + delta;
    const wholeMinutes = Math.floor(totalMs / 60000);

    setRunning(false);
    setStartedAtMs(null);

    // Guard: sessions over 180 minutes are split or prevented to avoid data loss.
    if (wholeMinutes > 180) {
      toast.error('Session too long — please stop and log in under 3-hour blocks, or split your session.');
      return;
    }

    if (wholeMinutes >= 1) {
      // Reset timer state only after successful log.
      mutateRef.current(
        { date, focus_delta: wholeMinutes },
        {
          onSuccess: () => {
            setAccumulatedMs(0);
            setElapsedSeconds(0);
            toast.success(`Logged ${wholeMinutes} min${wholeMinutes === 1 ? '' : 's'} of focus`);
          },
          onError: () => {
            setAccumulatedMs(0); // preserve state on error too, so user can retry
            setElapsedSeconds(0);
            toast.error('Could not log focus session — please try again.');
          },
        },
      );
    } else if (totalMs > 0) {
      toast.info('Run for at least 1 minute to log focus time');
    }
  }

  const shownSeconds =
    mode === 'pomodoro' ? Math.max(0, TOTAL_SECONDS - elapsedSeconds) : elapsedSeconds;
  const progress =
    mode === 'pomodoro'
      ? Math.min(1, elapsedSeconds / TOTAL_SECONDS)
      : Math.min(1, elapsedSeconds / (60 * 60));

  // Flower grows from stem to full bloom as the session advances.
  const stemHeight = 14 + progress * 24;
  const bloomScale = 0.25 + progress * 0.75;

  return (
    <div
      id="today-focus-card"
      className="frosted-card flex flex-col justify-between rounded-2xl p-5 min-h-[168px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/tasks"
          className="group inline-flex min-h-11 items-center gap-2 font-display text-base font-semibold text-[var(--text)] underline-offset-4 hover:underline"
        >
          <span>Focus flower</span>
          <ArrowRight
            className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
        <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
          {focusMinutes} min today
        </span>
      </div>

      {/* Segmented mode toggle: Pomodoro | Stopwatch */}
      <div
        role="tablist"
        aria-label="Focus timer mode"
        className="mt-2.5 grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'pomodoro'}
          onClick={() => handleSwitchMode('pomodoro')}
          className={`min-h-11 rounded-md px-2 text-xs font-semibold transition-colors cursor-pointer ${
            mode === 'pomodoro'
              ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
              : 'text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          Pomodoro
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'stopwatch'}
          onClick={() => handleSwitchMode('stopwatch')}
          className={`min-h-11 rounded-md px-2 text-xs font-semibold transition-colors cursor-pointer ${
            mode === 'stopwatch'
              ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
              : 'text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          Stopwatch
        </button>
      </div>

      <div className="my-3 flex items-center gap-4">
        <svg viewBox="0 0 64 64" className="h-16 w-16 shrink-0" aria-hidden="true">
          <rect x="20" y="50" width="24" height="10" rx="3" fill="#5B4B8A" opacity="0.25" />
          <line
            x1="32"
            y1="50"
            x2="32"
            y2={50 - stemHeight}
            stroke="#2F9E74"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <g transform={`translate(32, ${50 - stemHeight}) scale(${bloomScale})`}>
            {[0, 72, 144, 216, 288].map((angle) => (
              <circle
                key={angle}
                cx={Math.cos((angle * Math.PI) / 180) * 7}
                cy={Math.sin((angle * Math.PI) / 180) * 7}
                r="5.5"
                fill="#F2A61D"
              />
            ))}
            <circle cx="0" cy="0" r="4" fill="var(--text)" />
          </g>
        </svg>

        <div>
          <p className="font-display text-3xl font-bold tabular-nums">
            {formatTimer(shownSeconds)}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {mode === 'pomodoro' ? '25-minute calm sprint' : 'Open-ended focus count-up'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button className="flex-1" onClick={handleToggleRun}>
          {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {running ? 'Pause' : accumulatedMs > 0 ? 'Resume' : 'Start'}
        </Button>
        {mode === 'stopwatch' ? (
          <Button
            variant="leaf"
            onClick={handleStopwatchStopAndLog}
            disabled={!running && accumulatedMs === 0}
          >
            <Square className="h-4 w-4" />
            Stop &amp; Log
          </Button>
        ) : (
          <Button
            variant="outline"
            size="icon"
            aria-label="Reset focus timer"
            onClick={handleReset}
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Offline Web Audio Focus & Yoga Soundscapes */}
      <div className="mt-4 border-t border-[var(--border)] pt-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
            <Music2 className="h-3.5 w-3.5 text-[#F2A61D]" aria-hidden="true" />
            Focus &amp; Yoga Soundscapes (Offline)
          </span>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Volume2 className="h-3 w-3" aria-hidden="true" />
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={soundVolume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSoundVolume(v);
                soundscape.setVolume(v);
              }}
              aria-label="Soundscape volume"
              className="w-16 accent-[#F2A61D]"
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {SOUNDSCAPE_PRESETS.map((preset) => {
            const isPlaying = activeSound === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  soundscape.play(preset.id);
                  setActiveSound(soundscape.getActivePreset());
                }}
                className={`rounded-lg border px-2 py-1.5 text-left text-[11px] transition cursor-pointer ${
                  isPlaying
                    ? 'border-[#F2A61D] bg-[#F2A61D]/15 font-semibold text-[var(--text)]'
                    : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
                title={preset.desc}
              >
                <span className="block truncate">{preset.title}</span>
                <span className="block text-[10px] uppercase opacity-75">{preset.group}</span>
              </button>
            );
          })}
        </div>
        {isQaMode && (
          <div className="mt-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                mutateRef.current({ date, focus_minutes: focusMinutes + 195 })
              }
            >
              +195m Test
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
