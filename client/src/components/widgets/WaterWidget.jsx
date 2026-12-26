import { Link } from 'react-router';
import { ArrowRight, Droplets, Minus, Plus } from 'lucide-react';
import { DEFAULT_WATER_TARGET } from '@life-os/shared';
import { Button } from '../ui/primitives.jsx';
import { useUpdateLog } from '../../hooks/useQueries.js';

export function WaterWidget({ date, count = 0, targetGlasses = DEFAULT_WATER_TARGET }) {
  const updateLog = useUpdateLog();
  const safeTarget = Math.max(1, Number(targetGlasses) || DEFAULT_WATER_TARGET);
  const pct = Math.min(100, Math.round((count / safeTarget) * 100));

  function tap(delta) {
    if (delta < 0 && count === 0) return;
    updateLog.mutate({ date, water_delta: delta });
  }

  return (
    <div
      id="today-water-card"
      className="flat-panel flex flex-col justify-between rounded-2xl p-5 min-h-[168px]"
    >
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/settings"
          className="group inline-flex min-h-11 items-center gap-2 font-display text-base font-semibold text-[var(--text)] underline-offset-4 hover:underline"
        >
          <Droplets className="h-5 w-5 text-[#3B82D6]" aria-hidden="true" />
          <span>Water</span>
          <ArrowRight
            className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
        <span className="text-xs font-medium text-[var(--text-muted)]">Goal {safeTarget}</span>
      </div>

      <div className="my-3">
        <p className="font-display text-3xl font-bold tabular-nums">
          {count} <span className="text-sm font-normal text-[var(--text-muted)]">glasses</span>
        </p>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
          <div
            className="h-full rounded-full bg-[#3B82D6] transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label="Remove one glass of water"
          onClick={() => tap(-1)}
          disabled={count === 0}
        >
          <Minus className="h-4 w-4" />
        </Button>
        <Button className="flex-1" aria-label="Add one glass of water" onClick={() => tap(1)}>
          <Plus className="h-4 w-4" />
          +1 glass
        </Button>
      </div>
    </div>
  );
}
