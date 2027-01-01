import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Droplets, Minus, Plus } from 'lucide-react';
import { DEFAULT_WATER_TARGET } from '@life-os/shared';
import { Button } from '../ui/primitives.jsx';
import { useUpdateLog } from '../../hooks/useQueries.js';
import { WaterTankBackground } from '../today/WaterTankBackground.jsx';

export function WaterWidget({ date, count = 0, targetGlasses = DEFAULT_WATER_TARGET }) {
  const updateLog = useUpdateLog();
  const [splashTick, setSplashTick] = useState(0);
  const safeTarget = Math.max(1, Number(targetGlasses) || DEFAULT_WATER_TARGET);
  const pct = Math.min(100, Math.round((count / safeTarget) * 100));

  function tap(delta) {
    if (delta < 0 && count === 0) return;
    if (delta > 0) setSplashTick((n) => n + 1);
    updateLog.mutate({ date, water_delta: delta });
  }

  return (
    <div
      id="today-water-card"
      className="flat-panel relative flex min-h-[168px] flex-col justify-between overflow-hidden rounded-2xl p-5"
    >
      <WaterTankBackground glasses={count} goal={safeTarget} splashTick={splashTick} />

      <div className="relative z-10 flex flex-1 flex-col justify-between">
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
          <span className="rounded-full bg-[var(--surface)]/75 px-2 py-0.5 text-xs font-medium text-[var(--text-muted)]">
            Goal {safeTarget}
          </span>
        </div>

        <div className="my-3">
          <p className="font-display text-3xl font-bold tabular-nums drop-shadow-[0_1px_1px_rgba(255,255,255,0.25)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
            {count} <span className="text-sm font-normal text-[var(--text-muted)]">glasses</span>
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--surface)]/70">
            <div
              className="h-full rounded-full bg-[#3B82D6] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="bg-[var(--surface)]/80"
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
    </div>
  );
}
