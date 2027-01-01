import { useMemo, useState } from 'react';
import { CalendarCheck, Check, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ENERGY_LEVELS, todayInTz } from '@life-os/shared';
import {
  useCreateTask,
  useDeleteTask,
  useGoals,
  useMoveTaskStatus,
  useTasksList,
} from '../hooks/useQueries.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { CommandBar } from '../components/CommandBar.jsx';
import { AiPromptBridgeModal } from '../components/ai/AiPromptBridgeModal.jsx';
import { EmptyState, ErrorState, ListPageSkeleton } from '../components/states/States.jsx';
import {
  Button,
  Input,
  Label,
  ResponsiveSheet,
  Select,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
} from '../components/ui/primitives.jsx';
import { cn, formatReadableDate, newUuid } from '../lib/utils.js';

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

const NO_GOAL_VALUE = '__none__';

export default function Tasks() {
  const today = todayInTz(new Date(), 'Asia/Kolkata');
  const [tab, setTab] = useState(today);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [draftId, setDraftId] = useState(newUuid);
  const [title, setTitle] = useState('');
  const [taskDate, setTaskDate] = useState(today);
  const [startTime, setStartTime] = useState('');
  const [durationMin, setDurationMin] = useState('30');
  const [energy, setEnergy] = useState('medium');
  const [goalId, setGoalId] = useState(NO_GOAL_VALUE);
  const [onBoard, setOnBoard] = useState(false);

  const tasksQuery = useTasksList({ date: tab, q: debouncedSearch });
  const goalsQuery = useGoals();
  const createTask = useCreateTask();
  const deleteTask = useDeleteTask();
  const moveStatus = useMoveTaskStatus();

  const goals = useMemo(() => goalsQuery.data?.goals || [], [goalsQuery.data]);
  const goalsById = useMemo(() => new Map(goals.map((g) => [g.id, g])), [goals]);

  const tasks = useMemo(() => {
    const pages = tasksQuery.data?.pages || [];
    const list = pages.flatMap((p) => p.tasks);
    if (tab !== today) return list;
    return [...list].sort((a, b) => {
      const aHas = Boolean(a.start_time);
      const bHas = Boolean(b.start_time);
      if (aHas && bHas) return a.start_time.localeCompare(b.start_time);
      if (aHas) return -1;
      if (bHas) return 1;
      return 0;
    });
  }, [tasksQuery.data, tab, today]);

  function openNewTask() {
    setDraftId(newUuid());
    setTitle('');
    setTaskDate(tab === 'inbox' ? '' : today);
    setStartTime('');
    setDurationMin('30');
    setEnergy('medium');
    setGoalId(NO_GOAL_VALUE);
    setOnBoard(false);
    setSheetOpen(true);
  }

  async function handleCreate(event) {
    event.preventDefault();
    if (!title.trim()) {
      toast.error('Enter a task title');
      return;
    }
    try {
      await createTask.mutateAsync({
        id: draftId,
        title: title.trim(),
        on_board: onBoard,
        goal_id: goalId === NO_GOAL_VALUE ? null : goalId,
        task_date: taskDate || null,
        start_time: startTime || null,
        duration_min: Number(durationMin) || 30,
        energy_level: energy,
      });
      toast.success(onBoard ? 'Added to board' : 'Task added');
      setSheetOpen(false);
    } catch (err) {
      toast.error(err.message || 'Could not add task');
    }
  }

  if (tasksQuery.isLoading) return <ListPageSkeleton rows={6} />;
  if (tasksQuery.isError) {
    return <ErrorState message="Could not load your tasks." onRetry={() => tasksQuery.refetch()} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Tasks</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Inbox to-dos, timeline, and quick commands.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={openNewTask}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New task
          </Button>
          <Button variant="outline" onClick={() => setPromptOpen(true)}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            AI Prompt
          </Button>
        </div>
      </div>

      <CommandBar date={today} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value={today}>Today</TabsTrigger>
            <TabsTrigger value="inbox">Inbox</TabsTrigger>
            <TabsTrigger value="all">All</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <Input
            id="tasks-search"
            name="tasksSearch"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks…"
            aria-label="Search tasks"
            className="pl-9"
          />
        </div>
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title={debouncedSearch ? 'No matching tasks' : 'Nothing here yet'}
          description={
            debouncedSearch
              ? 'Try another search word or clear the filter.'
              : 'Capture a quick to-do or schedule a focused block for today.'
          }
          actionLabel="Add task"
          onAction={openNewTask}
        />
      ) : (
        <div className="flat-panel divide-y divide-[var(--border)] rounded-2xl">
          {tasks.map((task) => {
            const isDone = task.status === 'DONE';
            const linkedGoal = task.goal_id ? goalsById.get(task.goal_id) : null;
            const goalStyle = linkedGoal
              ? GOAL_COLOR_STYLES[linkedGoal.color_token] || GOAL_COLOR_STYLES.marigold
              : null;
            return (
              <div key={task.id} className="flex items-center gap-3 px-4 py-3.5">
                {task.on_board ? (
                  <span
                    className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-muted)] px-2 text-xs font-semibold text-[var(--text-muted)]"
                    title="Move board cards from the Board tab"
                  >
                    Board
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label={
                      isDone ? `Mark "${task.title}" incomplete` : `Mark "${task.title}" done`
                    }
                    onClick={() =>
                      moveStatus.mutate({ id: task.id, status: isDone ? 'TODO' : 'DONE' })
                    }
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                      isDone
                        ? 'border-[#2F9E74] bg-[#2F9E74] text-[#14213D]'
                        : 'border-[var(--border)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    {isDone && <Check className="h-5 w-5" aria-hidden="true" />}
                  </button>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`truncate text-sm font-medium ${
                        isDone ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'
                      }`}
                    >
                      {task.title}
                    </p>
                    {linkedGoal && goalStyle && (
                      <span
                        className={cn(
                          'inline-flex max-w-[140px] items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                          goalStyle.pill,
                        )}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: goalStyle.dot }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{linkedGoal.title}</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {formatReadableDate(task.task_date)}
                    {task.start_time ? ` · ${task.start_time}–${task.end_time || ''}` : ''}
                    {` · ${task.duration_min}m · ${task.energy_level}`}
                    {task.on_board ? ` · ${task.status}` : ''}
                  </p>
                </div>

                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete "${task.title}"`}
                  onClick={() =>
                    deleteTask.mutate(task.id, {
                      onError: (err) => toast.error(err.message || 'Could not delete'),
                    })
                  }
                >
                  <Trash2 className="h-4 w-4 text-[var(--text-muted)]" />
                </Button>
              </div>
            );
          })}
        </div>
      )}

      {tasksQuery.hasNextPage && (
        <div className="flex justify-center">
          <Button
            variant="outline"
            onClick={() => tasksQuery.fetchNextPage()}
            disabled={tasksQuery.isFetchingNextPage}
          >
            {tasksQuery.isFetchingNextPage ? 'Loading…' : 'Load more'}
          </Button>
        </div>
      )}

      <ResponsiveSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="New task"
        description="Quick to-dos toggle in one tap; board tasks follow the 3-card WIP limit."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <Label htmlFor="task-title">Title</Label>
            <Input
              id="task-title"
              name="taskTitle"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Read 20 pages"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="task-date">Date (blank = inbox)</Label>
              <Input
                id="task-date"
                name="taskDate"
                type="date"
                value={taskDate}
                onChange={(e) => setTaskDate(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="task-time">Start time</Label>
              <Input
                id="task-time"
                name="taskStartTime"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="task-duration">Minutes</Label>
              <Input
                id="task-duration"
                name="taskDurationMin"
                type="number"
                min={5}
                max={720}
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
              />
            </div>
            <div>
              <Label>Energy</Label>
              <Select
                value={energy}
                onValueChange={setEnergy}
                aria-label="Energy level"
                options={ENERGY_LEVELS.map((lvl) => ({
                  value: lvl,
                  label: lvl.charAt(0).toUpperCase() + lvl.slice(1),
                }))}
              />
            </div>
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

          <div className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3 py-3">
            <div>
              <p className="text-sm font-medium">Put on Kanban board</p>
              <p className="text-xs text-[var(--text-muted)]">Follows To Do → In Progress → Done</p>
            </div>
            <Switch
              checked={onBoard}
              onCheckedChange={setOnBoard}
              aria-label="Put on Kanban board"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createTask.isPending}>
              {createTask.isPending ? 'Saving…' : 'Save task'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      <AiPromptBridgeModal
        open={promptOpen}
        onOpenChange={setPromptOpen}
        defaultPresetId="exam_timetable"
        defaultDate={today}
        busyItems={tasks}
        existingTasks={tasks}
        defaultGoalId={goalId !== NO_GOAL_VALUE ? goalId : null}
      />
    </div>
  );
}
