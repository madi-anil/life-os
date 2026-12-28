import { Link } from 'react-router';
import { CheckCircle2, Flame, ShieldCheck, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useCircle, useCircleRecap, useDeleteMyCircleShare } from '../hooks/useQueries.js';
import { EmptyState, ErrorState, ListPageSkeleton } from '../components/states/States.jsx';
import { CirclePinGate } from '../components/CirclePinGate.jsx';
import { Button } from '../components/ui/primitives.jsx';
import { formatReadableDate } from '../lib/utils.js';

export default function Circle() {
  const circleQuery = useCircle();
  const recapQuery = useCircleRecap();
  const deleteMyShare = useDeleteMyCircleShare();

  if (circleQuery.isLoading) return <ListPageSkeleton rows={4} />;
  if (circleQuery.isError) {
    return (
      <ErrorState
        message="Could not load weekly Circle shares."
        onRetry={() => circleQuery.refetch()}
      />
    );
  }

  const data = circleQuery.data || { week_start: '', shares: [], my_share: null };
  const shares = data.shares || [];
  const myShare = data.my_share;

  async function handleRemoveMyShare() {
    try {
      await deleteMyShare.mutateAsync(data.week_start);
      toast.success('Removed your share from this week’s Circle');
    } catch (err) {
      toast.error(err.message || 'Could not remove your share');
    }
  }

  return (
    <div className="space-y-6">
      <CirclePinGate />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Circle</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Week of {formatReadableDate(data.week_start)} · opt-in weekly check-in
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {myShare && (
            <Button
              variant="outline"
              onClick={handleRemoveMyShare}
              disabled={deleteMyShare.isPending}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {deleteMyShare.isPending ? 'Removing…' : 'Remove my share'}
            </Button>
          )}
          <Button asChild>
            <Link to="/today">Weekly Review</Link>
          </Button>
        </div>
      </div>

      <div className="flat-panel flex items-start gap-3 rounded-2xl p-4">
        <ShieldCheck
          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--leaf-text)]"
          aria-hidden="true"
        />
        <p className="text-xs leading-relaxed text-[var(--text-muted)]">
          Only members who turn on{' '}
          <strong className="text-[var(--text)]">Share summary to Circle</strong> during their
          Weekly Review appear here—and only with task %, habit strength %, and an optional win
          note. Tasks, rupee amounts, icks, and vision photos stay completely private.
        </p>
      </div>

      {/* Opt-in Weekly Circle Recap (aggregate-only) */}
      {recapQuery.data && (
        <section aria-label="Weekly Circle Recap" className="flat-panel rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-[var(--text)]">Weekly recap</h2>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Opted-in aggregate only
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-[var(--surface-muted)] px-3 py-2.5">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Opted in</p>
              <p className="mt-0.5 font-display text-xl font-bold tabular-nums">
                {recapQuery.data.opted_in_count}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-muted)] px-3 py-2.5">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Avg tasks</p>
              <p className="mt-0.5 font-display text-xl font-bold tabular-nums">
                {recapQuery.data.avg_task_completion_pct}%
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-muted)] px-3 py-2.5">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Avg habits</p>
              <p className="mt-0.5 font-display text-xl font-bold tabular-nums">
                {recapQuery.data.avg_habit_strength_pct}%
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-muted)] px-3 py-2.5">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Group streak</p>
              <p className="mt-0.5 font-display text-xl font-bold tabular-nums">
                {recapQuery.data.group_streak_weeks} wk
                {recapQuery.data.group_streak_weeks === 1 ? '' : 's'}
              </p>
            </div>
          </div>
          {Array.isArray(recapQuery.data.popular_tags) &&
            recapQuery.data.popular_tags.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-[var(--text-muted)]">Shared tags:</span>
                {recapQuery.data.popular_tags.map((item) => (
                  <span
                    key={item.tag}
                    className="rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text)]"
                  >
                    #{item.tag} ({item.count})
                  </span>
                ))}
              </div>
            )}
        </section>
      )}

      {shares.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No shares yet this week"
          description="Run your Weekly Review on Today and toggle sharing on if you want to post a win."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shares.map((share) => {
            const isMine = myShare?.id === share.id;
            return (
              <article
                key={share.id}
                className="flat-panel flex flex-col justify-between gap-4 rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="truncate font-display text-lg font-semibold text-[var(--text)]">
                      {share.display_name}
                    </h2>
                    {isMine && (
                      <span className="shrink-0 rounded-full bg-[#F2A61D]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#925E04] dark:text-[#FFD27D]">
                        You
                      </span>
                    )}
                  </div>

                  {share.win_note ? (
                    <p className="mt-2.5 text-sm leading-relaxed text-[var(--text)]">
                      “{share.win_note}”
                    </p>
                  ) : (
                    <p className="mt-2.5 text-xs italic text-[var(--text-muted)]">
                      Shared weekly check-in
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-3">
                  <div className="rounded-xl bg-[var(--surface-muted)] px-3 py-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#2F9E74]" aria-hidden="true" />
                      Tasks
                    </div>
                    <p className="mt-0.5 font-display text-lg font-bold tabular-nums">
                      {share.task_completion_pct}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-[var(--surface-muted)] px-3 py-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                      <Flame className="h-3.5 w-3.5 text-[#F2A61D]" aria-hidden="true" />
                      Habits
                    </div>
                    <p className="mt-0.5 font-display text-lg font-bold tabular-nums">
                      {share.habit_strength_pct}%
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
