import { useEffect, useState } from 'react';
import { BarChart3, Users } from 'lucide-react';
import { computePersonalWeeklyRecap } from '@life-os/shared';
import { fetchCircleWeeklyAggregate } from '../lib/circleClient.js';
import { useCircleVault } from '../hooks/useCircleVault.jsx';
import { Card } from '../components/ui/primitives.jsx';

export default function WeeklyRecap() {
  const { circleUser, vaultState } = useCircleVault();
  const recap = computePersonalWeeklyRecap(vaultState, new Date(), 'Asia/Kolkata');
  const [circleTotals, setCircleTotals] = useState(null);

  useEffect(() => {
    if (!circleUser) return;
    let active = true;
    fetchCircleWeeklyAggregate()
      .then((d) => {
        if (active) setCircleTotals(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [circleUser]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-2">
          <BarChart3 className="h-7 w-7 text-[#F2A61D]" aria-hidden="true" />
          Weekly Recap
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          {recap.startDate} to {recap.endDate} · personal rhythm &amp; opt-in circle totals
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Completed Tasks', recap.completedTasks],
          ['Habit Check-Ins', recap.habitCompletions],
          ['Focus Minutes', `${recap.focusMinutes}m`],
          ['Avg Mood (1–6)', recap.avgMoodScore ?? '—'],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-xs text-[var(--text-muted)]">{label}</p>
            <p className="mt-1 font-display text-2xl font-bold">{value}</p>
          </Card>
        ))}
      </div>

      <Card className="p-5 space-y-3">
        <h2 className="font-display text-lg font-semibold">7-Day Mood Trend</h2>
        <div className="grid grid-cols-7 gap-2 items-end h-32 pt-4">
          {recap.moodSeries.map((pt) => {
            const pct = pt.score ? Math.round((pt.score / 6) * 100) : 8;
            return (
              <div key={pt.date} className="flex flex-col items-center gap-1 h-full justify-end">
                <div
                  className="w-full max-w-[36px] rounded-t-lg bg-gradient-to-t from-[#14213D] to-[#F2A61D]"
                  style={{ height: `${pct}%` }}
                  title={`${pt.date}: ${pt.level || 'not logged'}`}
                />
                <span className="text-[10px] text-[var(--text-muted)]">{pt.date.slice(5)}</span>
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="p-5 space-y-2">
        <h2 className="font-display text-lg font-semibold">Care Consistency</h2>
        <p className="text-sm text-[var(--text-muted)]">
          Water goal days: <strong>{recap.waterGoalDays}</strong> · Meals logged:{' '}
          <strong>{recap.mealsLoggedCount}</strong> · Wrap-Up nights:{' '}
          <strong>{recap.wrapUpDays}</strong>
        </p>
      </Card>

      <Card className="p-5 space-y-2">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Anonymous Circle Totals</h2>
        </div>
        {circleTotals ? (
          <p className="text-sm text-[var(--text-muted)]">
            Opted-in friends: <strong>{circleTotals.optedInCount}</strong> · Tasks:{' '}
            <strong>{circleTotals.totalCompletedTasks}</strong> · Habits:{' '}
            <strong>{circleTotals.totalHabitCompletions}</strong> · Focus:{' '}
            <strong>{circleTotals.totalFocusMinutes}m</strong>
          </p>
        ) : (
          <p className="text-sm text-[var(--text-muted)]">
            Sign in with your encrypted Friend Circle account on Circle to view anonymous opted-in
            totals.
          </p>
        )}
      </Card>
    </div>
  );
}
