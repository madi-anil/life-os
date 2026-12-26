import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Check,
  Pencil,
  PiggyBank,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { ICK_TRIGGER_TAGS, todayInTz } from '@life-os/shared';
import {
  useCreateIck,
  useCreateIckEvent,
  useCreateTask,
  useDeleteIck,
  useDeleteIckPledge,
  useIcks,
  useUpdateIck,
} from '../hooks/useQueries.js';
import { EmptyState, ErrorState, ListPageSkeleton } from '../components/states/States.jsx';
import { Button, Input, Label, ResponsiveSheet } from '../components/ui/primitives.jsx';
import { ICK_TEMPLATES } from '../lib/constants.js';
import { formatINR, newUuid } from '../lib/utils.js';

function formatSavedTime(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const nf = new Intl.NumberFormat('en-IN');
  if (mins < 60) return `${nf.format(mins)} min`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${nf.format(hours)}h ${rem}m` : `${nf.format(hours)}h`;
}

export default function IckList() {
  const today = todayInTz(new Date(), 'Asia/Kolkata');
  const icksQuery = useIcks();
  const createIck = useCreateIck();
  const updateIck = useUpdateIck();
  const deleteIck = useDeleteIck();
  const createIckEvent = useCreateIckEvent();
  const deleteIckPledge = useDeleteIckPledge();
  const createTask = useCreateTask();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingIck, setEditingIck] = useState(null);
  const [title, setTitle] = useState('');
  const [counterGoal, setCounterGoal] = useState('');
  const [reasonWhy, setReasonWhy] = useState('');
  const [costInr, setCostInr] = useState('');
  const [minutesSaved, setMinutesSaved] = useState('');
  const [slipPickerIckId, setSlipPickerIckId] = useState(null);

  function openForm(prefill = { title: '', counter_goal: '' }, existing = null) {
    setEditingIck(existing);
    setTitle(existing ? existing.title : prefill.title || '');
    setCounterGoal(existing ? existing.counter_goal : prefill.counter_goal || '');
    setReasonWhy(existing?.reason_why || '');
    setCostInr(
      existing?.cost_inr !== null && existing?.cost_inr !== undefined
        ? String(existing.cost_inr)
        : '',
    );
    setMinutesSaved(
      existing?.minutes_saved !== null && existing?.minutes_saved !== undefined
        ? String(existing.minutes_saved)
        : '',
    );
    setSheetOpen(true);
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!title.trim() || !counterGoal.trim()) return;

    const payload = {
      title: title.trim(),
      counter_goal: counterGoal.trim(),
      reason_why: reasonWhy.trim() || null,
      cost_inr: costInr.trim() !== '' ? Number(costInr) : null,
      minutes_saved: minutesSaved.trim() !== '' ? Number(minutesSaved) : null,
    };

    try {
      if (editingIck) {
        await updateIck.mutateAsync({ id: editingIck.id, ...payload });
        toast.success('Updated ick');
      } else {
        await createIck.mutateAsync(payload);
        toast.success('Added to your Ick List');
      }
      setSheetOpen(false);
      setEditingIck(null);
    } catch (err) {
      toast.error(err.message || 'Could not save ick');
    }
  }

  async function handleTogglePledge(ick) {
    try {
      if (ick.pledged_today) {
        await deleteIckPledge.mutateAsync({ id: ick.id, date: today });
        toast.success('Removed today’s pledge');
      } else {
        await createIckEvent.mutateAsync({
          id: ick.id,
          event_type: 'PLEDGE',
          event_date: today,
        });
        toast.success('Pledged for today');
      }
    } catch (err) {
      toast.error(err.message || 'Could not update pledge');
    }
  }

  async function handleLogSlip(ick, triggerTag) {
    try {
      await createIckEvent.mutateAsync({
        id: ick.id,
        event_type: 'SLIP',
        event_date: today,
        trigger_tag: triggerTag || null,
      });
      setSlipPickerIckId(null);
      toast.success(
        triggerTag
          ? `Logged slip (${triggerTag}) — tomorrow is a clean slate`
          : 'Logged slip — tomorrow is a clean slate',
      );
    } catch (err) {
      toast.error(err.message || 'Could not log slip');
    }
  }

  async function handleAddToBoard(ick) {
    try {
      await createTask.mutateAsync({
        id: newUuid(),
        ick_id: ick.id,
        title: ick.counter_goal,
        on_board: true,
        duration_min: 30,
        energy_level: 'medium',
      });
      toast.success('Added counter-goal to your Board');
    } catch (err) {
      toast.error(err.message || 'Could not add to board');
    }
  }

  if (icksQuery.isLoading) return <ListPageSkeleton rows={4} />;
  if (icksQuery.isError) {
    return (
      <ErrorState message="Could not load your Ick List." onRetry={() => icksQuery.refetch()} />
    );
  }

  const icks = icksQuery.data?.icks || [];
  const savings = icksQuery.data?.savings_2027 || {
    total_inr_saved: 0,
    total_minutes_saved: 0,
    clean_pledge_days: 0,
  };
  const nf = new Intl.NumberFormat('en-IN');
  const isSaving = createIck.isPending || updateIck.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Ick List</h1>
          <p className="text-sm text-[var(--text-muted)]">
            What you are leaving behind in 2027—and the counter-goal replacing it.
          </p>
        </div>
        <Button onClick={() => openForm()}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add ick
        </Button>
      </div>

      {/* Saved in 2027 counter card */}
      <section
        aria-label="Saved in 2027"
        className="flat-panel rounded-2xl p-5"
        data-testid="saved-in-2027-card"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2F9E74]/15 text-[var(--leaf-text)]">
              <PiggyBank className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold">Saved in 2027</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Counted from clean pledge days without slips ({nf.format(savings.clean_pledge_days)}{' '}
                clean pledge {savings.clean_pledge_days === 1 ? 'day' : 'days'})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-baseline gap-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Money saved
              </p>
              <p className="font-display text-2xl font-bold tabular-nums text-[var(--leaf-text)]">
                {formatINR(savings.total_inr_saved)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Time reclaimed
              </p>
              <p className="font-display text-2xl font-bold tabular-nums text-[var(--text)]">
                {formatSavedTime(savings.total_minutes_saved)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {icks.length === 0 ? (
        <EmptyState
          icon={Ban}
          title="No icks logged yet"
          description="Pick one habit to drop or start from a template below."
          actionLabel="Add your first ick"
          onAction={() => openForm()}
        />
      ) : (
        <div className="flat-panel divide-y divide-[var(--border)] rounded-2xl">
          {icks.map((ick) => {
            const triggerEntries = Object.entries(ick.trigger_counts || {}).filter(
              ([, count]) => count > 0,
            );
            const isSlipOpen = slipPickerIckId === ick.id;

            return (
              <div key={ick.id} className="space-y-3 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[var(--rose-text)] line-through">
                      {ick.title}
                    </p>
                    <p className="mt-0.5 text-base font-semibold text-[var(--text)]">
                      {ick.counter_goal}
                    </p>
                    {ick.reason_why && (
                      <p className="mt-1 text-xs text-[var(--text-muted)]">Why: {ick.reason_why}</p>
                    )}

                    {(ick.cost_inr !== null ||
                      ick.minutes_saved !== null ||
                      triggerEntries.length > 0) && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {ick.cost_inr !== null && ick.cost_inr > 0 && (
                          <span className="rounded-full bg-[#2F9E74]/14 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--leaf-text)]">
                            {formatINR(ick.cost_inr)}/day
                          </span>
                        )}
                        {ick.minutes_saved !== null && ick.minutes_saved > 0 && (
                          <span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
                            {ick.minutes_saved}m/day
                          </span>
                        )}
                        {triggerEntries.map(([tag, count]) => (
                          <span
                            key={tag}
                            className="rounded-full bg-[#D6455D]/12 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--rose-text)]"
                          >
                            {tag}: {count}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant={ick.pledged_today ? 'leaf' : 'outline'}
                      aria-pressed={ick.pledged_today}
                      disabled={createIckEvent.isPending || deleteIckPledge.isPending}
                      onClick={() => handleTogglePledge(ick)}
                    >
                      {ick.pledged_today ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      )}
                      {ick.pledged_today ? 'Pledged today' : 'Pledge today'}
                    </Button>
                    <Button
                      size="sm"
                      variant={isSlipOpen ? 'secondary' : 'outline'}
                      aria-expanded={isSlipOpen}
                      disabled={createIckEvent.isPending}
                      onClick={() => setSlipPickerIckId(isSlipOpen ? null : ick.id)}
                    >
                      <AlertTriangle
                        className="h-4 w-4 text-[var(--rose-text)]"
                        aria-hidden="true"
                      />
                      Slip
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleAddToBoard(ick)}
                      disabled={createTask.isPending}
                    >
                      Add to board
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit "${ick.title}"`}
                      onClick={() => openForm(undefined, ick)}
                    >
                      <Pencil className="h-4 w-4 text-[var(--text-muted)]" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete "${ick.title}"`}
                      onClick={() =>
                        deleteIck.mutate(ick.id, {
                          onError: (err) => toast.error(err.message || 'Could not delete'),
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4 text-[var(--text-muted)]" />
                    </Button>
                  </div>
                </div>

                {isSlipOpen && (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3">
                    <p className="mb-2 text-xs font-semibold text-[var(--text)]">
                      What triggered the slip? (tap a chip to log)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {ICK_TRIGGER_TAGS.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          disabled={createIckEvent.isPending}
                          onClick={() => handleLogSlip(ick, tag)}
                          className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[#D6455D] hover:bg-[#D6455D]/12 cursor-pointer disabled:opacity-50"
                        >
                          {tag}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={createIckEvent.isPending}
                        onClick={() => handleLogSlip(ick, null)}
                        className="inline-flex min-h-11 items-center rounded-lg border border-transparent px-3 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        Log without tag
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Editable starter templates */}
      <section aria-label="Counter-goal templates">
        <h2 className="mb-3 font-display text-lg font-semibold">Starter templates</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {ICK_TEMPLATES.map((tpl) => (
            <button
              key={tpl.title}
              type="button"
              onClick={() => openForm(tpl)}
              className="flat-panel rounded-xl p-4 text-left transition-colors hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              <p className="text-xs font-medium text-[var(--text-muted)]">{tpl.title}</p>
              <p className="mt-1 text-sm font-semibold text-[var(--text)]">{tpl.counter_goal}</p>
            </button>
          ))}
        </div>
      </section>

      <ResponsiveSheet
        open={sheetOpen}
        onOpenChange={(open) => {
          setSheetOpen(open);
          if (!open) setEditingIck(null);
        }}
        title={editingIck ? 'Edit ick & counter-goal' : 'Add an ick & counter-goal'}
        description="Edit freely. Finished tasks linked to an ick move your mountain flag up."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <Label htmlFor="ick-title">What to drop</Label>
            <Input
              id="ick-title"
              name="ickTitle"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Late-night scrolling"
              required
            />
          </div>
          <div>
            <Label htmlFor="ick-goal">Counter-goal</Label>
            <Input
              id="ick-goal"
              name="counterGoal"
              value={counterGoal}
              onChange={(e) => setCounterGoal(e.target.value)}
              placeholder="e.g. Charge phone outside bedroom at 10:30 PM"
              required
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <Label htmlFor="ick-reason" className="mb-0">
                Reason Why (optional)
              </Label>
              <span className="text-xs tabular-nums text-[var(--text-muted)]">
                {reasonWhy.length}/280
              </span>
            </div>
            <Input
              id="ick-reason"
              name="reasonWhy"
              value={reasonWhy}
              onChange={(e) => setReasonWhy(e.target.value)}
              maxLength={280}
              placeholder="e.g. Wake up rested for my morning run"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ick-cost">Est. cost saved (₹)</Label>
              <Input
                id="ick-cost"
                name="costInr"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={costInr}
                onChange={(e) => setCostInr(e.target.value)}
                placeholder="e.g. 250"
              />
            </div>
            <div>
              <Label htmlFor="ick-minutes">Minutes saved</Label>
              <Input
                id="ick-minutes"
                name="minutesSaved"
                type="number"
                inputMode="numeric"
                min="0"
                max="1440"
                step="1"
                value={minutesSaved}
                onChange={(e) => setMinutesSaved(e.target.value)}
                placeholder="e.g. 45"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
