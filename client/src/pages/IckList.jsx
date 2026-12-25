import { useState } from 'react';
import { ArrowRight, Ban, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useCreateIck, useCreateTask, useDeleteIck, useIcks } from '../hooks/useQueries.js';
import { EmptyState, ErrorState, ListPageSkeleton } from '../components/states/States.jsx';
import { Button, Input, Label, ResponsiveSheet } from '../components/ui/primitives.jsx';
import { ICK_TEMPLATES } from '../lib/constants.js';
import { newUuid } from '../lib/utils.js';

export default function IckList() {
  const icksQuery = useIcks();
  const createIck = useCreateIck();
  const deleteIck = useDeleteIck();
  const createTask = useCreateTask();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [counterGoal, setCounterGoal] = useState('');

  function openForm(prefill = { title: '', counter_goal: '' }) {
    setTitle(prefill.title);
    setCounterGoal(prefill.counter_goal);
    setSheetOpen(true);
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!title.trim() || !counterGoal.trim()) return;
    try {
      await createIck.mutateAsync({
        title: title.trim(),
        counter_goal: counterGoal.trim(),
      });
      setSheetOpen(false);
      toast.success('Added to your Ick List');
    } catch (err) {
      toast.error(err.message || 'Could not save ick');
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
      <ErrorState
        message="Could not load your Ick List."
        onRetry={() => icksQuery.refetch()}
      />
    );
  }

  const icks = icksQuery.data?.icks || [];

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
          {icks.map((ick) => (
            <div
              key={ick.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[var(--rose-text)] line-through">
                  {ick.title}
                </p>
                <p className="mt-0.5 text-base font-semibold text-[var(--text)]">
                  {ick.counter_goal}
                </p>
              </div>
              <div className="flex items-center gap-2">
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
          ))}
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
        onOpenChange={setSheetOpen}
        title="Add an ick & counter-goal"
        description="Edit freely. Finished tasks linked to an ick move your mountain flag up."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <Label htmlFor="ick-title">What to drop</Label>
            <Input
              id="ick-title"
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
              value={counterGoal}
              onChange={(e) => setCounterGoal(e.target.value)}
              placeholder="e.g. Charge phone outside bedroom at 10:30 PM"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createIck.isPending}>
              {createIck.isPending ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
