import { useMemo, useState } from 'react';
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { ArrowLeft, ArrowRight, GripVertical, Kanban, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ALLOWED_TRANSITIONS, WIP_LIMIT, todayInTz } from '@life-os/shared';
import {
  useBoard,
  useCreateTask,
  useDeleteTask,
  useGoals,
  useMoveTaskStatus,
} from '../hooks/useQueries.js';
import { AiPromptBridgeModal } from '../components/ai/AiPromptBridgeModal.jsx';
import { BoardSkeleton, EmptyState, ErrorState } from '../components/states/States.jsx';
import { Button, Input, Label, ResponsiveSheet, Select } from '../components/ui/primitives.jsx';
import { STATUS_LABELS } from '../lib/constants.js';
import { cn, newUuid } from '../lib/utils.js';

const COLUMNS = ['TODO', 'IN_PROGRESS', 'DONE'];
const NO_GOAL_VALUE = '__none__';

const GOAL_COLOR_STYLES = {
  marigold: {
    dot: '#F2A61D',
    pill: 'bg-[#F2A61D]/18 text-[#925E04] dark:text-[#FFD27D] border-[#F2A61D]/40',
  },
  leaf: {
    dot: '#2F9E74',
    pill: 'bg-[#2F9E74]/18 text-[#1D6E4F] dark:text-[#7CE5BC] border-[#2F9E74]/40',
  },
  sky: {
    dot: '#3B82D6',
    pill: 'bg-[#3B82D6]/16 text-[#1E569E] dark:text-[#93C5FD] border-[#3B82D6]/40',
  },
  dusk: {
    dot: '#6D59A8',
    pill: 'bg-[#6D59A8]/18 text-[#48377D] dark:text-[#C4B5FD] border-[#6D59A8]/40',
  },
  rose: {
    dot: '#D6455D',
    pill: 'bg-[#D6455D]/16 text-[#A3273D] dark:text-[#FDA4AF] border-[#D6455D]/40',
  },
};

function BoardCard({ card, goal, onMove, onDelete }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: card.id,
    data: { status: card.status },
  });

  const style = transform ? { transform: CSS.Translate.toString(transform) } : undefined;

  const allowed = ALLOWED_TRANSITIONS[card.status] || [];
  const goalStyle = goal ? GOAL_COLOR_STYLES[goal.color_token] || GOAL_COLOR_STYLES.marigold : null;

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={cn(
        'rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 transition-opacity',
        isDragging && 'z-20 opacity-80 ring-2 ring-[#F2A61D]',
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Drag "${card.title}"`}
          className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-muted)] cursor-grab active:cursor-grabbing touch-none"
        >
          <GripVertical className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--text)]">{card.title}</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {card.energy_level} energy · {card.duration_min}m{card.ick_id ? ' · Ick counter' : ''}
          </p>
          {goal && goalStyle && (
            <span
              className={cn(
                'mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                goalStyle.pill,
              )}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: goalStyle.dot }}
                aria-hidden="true"
              />
              <span className="truncate">{goal.title}</span>
            </span>
          )}
        </div>

        <button
          type="button"
          aria-label={`Delete "${card.title}"`}
          onClick={() => onDelete(card.id)}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--rose-text)] cursor-pointer"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Show ONLY allowed transition buttons from shared ALLOWED_TRANSITIONS map */}
      <div className="mt-3 flex flex-wrap gap-2">
        {allowed.map((nextStatus) => {
          const isBack = card.status === 'DONE' && nextStatus === 'IN_PROGRESS';
          return (
            <Button
              key={nextStatus}
              size="sm"
              variant={nextStatus === 'DONE' ? 'leaf' : 'outline'}
              onClick={() => onMove(card.id, nextStatus)}
            >
              {isBack && <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
              Move to {STATUS_LABELS[nextStatus]}
              {!isBack && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
            </Button>
          );
        })}
      </div>
    </article>
  );
}

function BoardColumn({ status, cards, count, hasMoreDone, goalsById, onMove, onDelete }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const wipFull = status === 'IN_PROGRESS' && count >= WIP_LIMIT;

  return (
    <section
      ref={setNodeRef}
      aria-label={`${STATUS_LABELS[status]} column`}
      className={cn(
        'w-[86vw] max-w-[340px] shrink-0 snap-center rounded-2xl border bg-[var(--surface-muted)] p-4 transition-colors lg:w-auto lg:max-w-none lg:min-w-0',
        isOver ? 'border-[#F2A61D] ring-2 ring-[#F2A61D]/40' : 'border-[var(--border)]',
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold text-[var(--text)]">
          {STATUS_LABELS[status]}
        </h2>
        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums',
            wipFull
              ? 'bg-[#D6455D] text-white'
              : 'bg-[var(--surface)] text-[var(--text-muted)] border border-[var(--border)]',
          )}
        >
          {status === 'IN_PROGRESS' ? `${count} / ${WIP_LIMIT}` : count}
        </span>
      </div>

      <div className="space-y-3 min-h-[140px]">
        {cards.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border)] px-3 py-8 text-center text-xs text-[var(--text-muted)]">
            No cards in {STATUS_LABELS[status]}
          </p>
        ) : (
          cards.map((card) => (
            <BoardCard
              key={card.id}
              card={card}
              goal={card.goal_id ? goalsById.get(card.goal_id) : null}
              onMove={onMove}
              onDelete={onDelete}
            />
          ))
        )}
        {hasMoreDone && (
          <p className="pt-1 text-center text-xs text-[var(--text-muted)]">
            Showing latest 20 of {count} done cards
          </p>
        )}
      </div>
    </section>
  );
}

export default function Board() {
  const today = todayInTz(new Date(), 'Asia/Kolkata');
  const boardQuery = useBoard();
  const goalsQuery = useGoals();
  const createTask = useCreateTask();
  const moveStatus = useMoveTaskStatus();
  const deleteTask = useDeleteTask();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [goalId, setGoalId] = useState(NO_GOAL_VALUE);
  const [draftId, setDraftId] = useState(newUuid);

  const goals = useMemo(() => goalsQuery.data?.goals || [], [goalsQuery.data]);
  const goalsById = useMemo(() => new Map(goals.map((g) => [g.id, g])), [goals]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
  );

  if (boardQuery.isLoading) return <BoardSkeleton />;
  if (boardQuery.isError) {
    return (
      <ErrorState message="Could not load the Kanban board." onRetry={() => boardQuery.refetch()} />
    );
  }

  const { columns, counts, hasMoreDone } = boardQuery.data;
  const totalCards = counts.TODO + counts.IN_PROGRESS + counts.DONE;
  const boardTasks = [...columns.TODO, ...columns.IN_PROGRESS, ...columns.DONE];

  function handleMove(id, nextStatus) {
    moveStatus.mutate({ id, status: nextStatus });
  }

  function handleDelete(id) {
    deleteTask.mutate(id, {
      onError: (err) => toast.error(err.message || 'Could not delete card'),
    });
  }

  function handleDragEnd(event) {
    const { active, over } = event;
    if (!over) return;
    const toStatus = over.id;
    const fromStatus = active.data.current?.status;
    if (!toStatus || toStatus === fromStatus) return;
    handleMove(active.id, toStatus);
  }

  async function handleAddCard(event) {
    event.preventDefault();
    if (!title.trim()) return;
    try {
      await createTask.mutateAsync({
        id: draftId,
        title: title.trim(),
        on_board: true,
        goal_id: goalId === NO_GOAL_VALUE ? null : goalId,
        duration_min: 30,
        energy_level: 'medium',
      });
      setTitle('');
      setGoalId(NO_GOAL_VALUE);
      setDraftId(newUuid());
      setSheetOpen(false);
      toast.success('Card added to To Do');
    } catch (err) {
      toast.error(err.message || 'Could not add card');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Board</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Swipe columns on phones. At most {WIP_LIMIT} cards in progress at once.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setPromptOpen(true)}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            AI Prompt
          </Button>
          <Button
            onClick={() => {
              setDraftId(newUuid());
              setTitle('');
              setGoalId(NO_GOAL_VALUE);
              setSheetOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add card
          </Button>
        </div>
      </div>

      {totalCards === 0 ? (
        <EmptyState
          icon={Kanban}
          title="Your board is clear"
          description="Add a focused goal card or send a counter-goal from your Ick List."
          actionLabel="Add first card"
          onAction={() => setSheetOpen(true)}
        />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
          <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
            {COLUMNS.map((status) => (
              <BoardColumn
                key={status}
                status={status}
                cards={columns[status]}
                count={counts[status]}
                hasMoreDone={status === 'DONE' && hasMoreDone}
                goalsById={goalsById}
                onMove={handleMove}
                onDelete={handleDelete}
              />
            ))}
          </div>
        </DndContext>
      )}

      <ResponsiveSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="New board card"
        description="Starts in To Do. Move to In Progress when you are actively working on it."
      >
        <form onSubmit={handleAddCard} className="space-y-4">
          <div>
            <Label htmlFor="board-title">Card title</Label>
            <Input
              id="board-title"
              name="boardTitle"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Ship week 1 habit streak"
              required
            />
          </div>
          <div>
            <Label>2027 Goal (optional)</Label>
            <Select
              value={goalId}
              onValueChange={setGoalId}
              aria-label="2027 Goal"
              options={[
                { value: NO_GOAL_VALUE, label: 'None' },
                ...goals.map((g) => ({ value: g.id, label: g.title })),
              ]}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createTask.isPending}>
              {createTask.isPending ? 'Adding…' : 'Add to To Do'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      <AiPromptBridgeModal
        open={promptOpen}
        onOpenChange={setPromptOpen}
        defaultPresetId="project_sprint"
        defaultDate={today}
        busyItems={boardTasks}
        existingTasks={boardTasks}
        defaultGoalId={goalId !== NO_GOAL_VALUE ? goalId : null}
      />
    </div>
  );
}
