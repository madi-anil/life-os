import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../ui/primitives.jsx';
import { useUpdateLog } from '../../hooks/useQueries.js';

const TOTAL_SECONDS = 25 * 60;

export function FocusTimerWidget({ date, focusMinutes = 0 }) {
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);
  const [running, setRunning] = useState(false);
  const updateLog = useUpdateLog();
  const mutateRef = useRef(updateLog.mutate);
  const secondsLeftRef = useRef(secondsLeft);

  useEffect(() => {
    mutateRef.current = updateLog.mutate;
  }, [updateLog.mutate]);

  useEffect(() => {
    secondsLeftRef.current = secondsLeft;
  }, [secondsLeft]);

  useEffect(() => {
    if (!running) return undefined;
    const targetEndMs = Date.now() + secondsLeftRef.current * 1000;
    let completed = false;

    const id = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((targetEndMs - Date.now()) / 1000));
      if (remaining <= 0) {
        if (completed) return;
        completed = true;
        clearInterval(id);
        setRunning(false);
        setSecondsLeft(TOTAL_SECONDS);
        mutateRef.current(
          { date, focus_delta: 25 },
          { onSuccess: () => toast.success('Focus session complete (+25 min)') },
        );
        return;
      }
      setSecondsLeft(remaining);
    }, 1000);

    return () => clearInterval(id);
  }, [running, date]);

  const progress = 1 - secondsLeft / TOTAL_SECONDS;
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  // Flower grows from stem to full bloom as the 25-minute timer advances.
  const stemHeight = 14 + progress * 24;
  const bloomScale = 0.25 + progress * 0.75;

  return (
    <div className="flat-panel flex flex-col justify-between rounded-2xl p-5 min-h-[168px]">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-base font-semibold">Focus flower</h3>
        <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
          {focusMinutes} min today
        </span>
      </div>

      <div className="my-2 flex items-center gap-4">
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
            <circle cx="0" cy="0" r="4" fill="#14213D" />
          </g>
        </svg>

        <div>
          <p className="font-display text-3xl font-bold tabular-nums">
            {mins}:{secs}
          </p>
          <p className="text-xs text-[var(--text-muted)]">25-minute calm sprint</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button className="flex-1" onClick={() => setRunning((r) => !r)}>
          {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {running ? 'Pause' : 'Start'}
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Reset focus timer"
          onClick={() => {
            setRunning(false);
            setSecondsLeft(TOTAL_SECONDS);
          }}
        >
          <RotateCcw className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
