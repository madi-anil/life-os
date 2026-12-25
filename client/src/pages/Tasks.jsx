import { useMemo, useState } from 'react';
import { CalendarCheck, Check, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ENERGY_LEVELS, todayInTz } from '@life-os/shared';
import {
  useCreateTask,
  useDeleteTask,
  useMoveTaskStatus,
  useTasksList,
} from '../hooks/useQueries.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { CommandBar } from '../components/CommandBar.jsx';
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
import { formatReadableDate, newUuid } from '../lib/utils.js';

export default function Tasks() {
  const today = todayInTz(new Date(), 'Asia/Kolkata');
  const [tab, setTab] = useState(today);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [draftId, setDraftId] = useState(newUuid);
  const [title, setTitle] = useState('');
  const [taskDate, setTaskDate] = useState(today);
  const [startTime, setStartTime] = useState('');
  const [durationMin, setDurationMin] = useState('30');
  const [energy, setEnergy] = useState('medium');
  const [onBoard, setOnBoard] = useState(false);

  const tasksQuery = useTasksList({ date: tab, q: debouncedSearch });
  const createTask = useCreateTask();
  const deleteTask = useDeleteTask();
  const moveStatus = useMoveTaskStatus();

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
        <Button onClick={openNewTask}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New task
        </Button>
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
                  <p
                    className={`truncate text-sm font-medium ${
                      isDone ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'
                    }`}
                  >
                    {task.title}
                  </p>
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
                type="date"
                value={taskDate}
                onChange={(e) => setTaskDate(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="task-time">Start time</Label>
              <Input
                id="task-time"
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
    </div>
  );
}
