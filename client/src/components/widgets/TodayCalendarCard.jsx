import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Download, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { monthDateBounds, monthInTz } from '@life-os/shared';
import { useCreateTask, useTasksList } from '../../hooks/useQueries.js';
import { downloadTaskIcs } from '../../lib/icsExport.js';
import { cn, formatMonthLabel, formatReadableDate } from '../../lib/utils.js';
import { Button, Input } from '../ui/primitives.jsx';

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function shiftMonth(monthStr, delta) {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function buildCalendarCells(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  const firstDay = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  // Monday-first offset: Sun=0 -> 6, Mon=1 -> 0, ...
  const offset = (firstDay.getUTCDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < offset; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(`${monthStr}-${String(d).padStart(2, '0')}`);
  }
  return cells;
}

export function TodayCalendarCard({ today }) {
  const [viewMonth, setViewMonth] = useState(() => monthInTz(new Date()));
  const [selectedDate, setSelectedDate] = useState(today);
  const [newTaskTitle, setNewTaskTitle] = useState('');

  const { start, end } = useMemo(() => monthDateBounds(viewMonth), [viewMonth]);
  const monthTasksQuery = useTasksList({ from: start, to: end, limit: 50 });
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = monthTasksQuery;
  const createTask = useCreateTask();

  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const tasks = useMemo(
    () => (monthTasksQuery.data?.pages || []).flatMap((p) => p.tasks || []),
    [monthTasksQuery.data],
  );

  const countByDate = useMemo(() => {
    const map = new Map();
    for (const task of tasks) {
      if (!task.task_date) continue;
      map.set(task.task_date, (map.get(task.task_date) || 0) + 1);
    }
    return map;
  }, [tasks]);

  const selectedTasks = useMemo(
    () => tasks.filter((t) => t.task_date === selectedDate),
    [tasks, selectedDate],
  );

  const cells = useMemo(() => buildCalendarCells(viewMonth), [viewMonth]);

  async function handleQuickAdd(event) {
    event.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return;
    try {
      await createTask.mutateAsync({
        id: crypto.randomUUID(),
        title,
        task_date: selectedDate,
        on_board: false,
      });
      setNewTaskTitle('');
      toast.success(`Added task for ${formatReadableDate(selectedDate)}`);
    } catch (err) {
      toast.error(err.message || 'Could not add task');
    }
  }

  function handleExportIcs(task) {
    try {
      downloadTaskIcs(task);
      toast.success('Calendar file (.ics) downloaded');
    } catch (err) {
      toast.error(err.message || 'Could not export calendar event');
    }
  }

  return (
    <section aria-label="Compact Calendar" className="flat-panel rounded-2xl p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-[var(--text)]">
            {formatMonthLabel(viewMonth)}
          </h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setViewMonth((m) => shiftMonth(m, -1))}
            aria-label="Previous month"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMonth(monthInTz(new Date()));
              setSelectedDate(today);
            }}
            className="min-h-11 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setViewMonth((m) => shiftMonth(m, 1))}
            aria-label="Next month"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_LABELS.map((d) => (
          <div key={d} className="pb-1 text-[11px] font-semibold text-[var(--text-muted)]">
            {d}
          </div>
        ))}
        {cells.map((dateStr, idx) => {
          if (!dateStr) return <div key={`empty-${idx}`} />;
          const count = countByDate.get(dateStr) || 0;
          const isSelected = dateStr === selectedDate;
          const isToday = dateStr === today;
          const dayNum = Number(dateStr.slice(8, 10));
          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => setSelectedDate(dateStr)}
              aria-pressed={isSelected}
              aria-label={`${formatReadableDate(dateStr)}${count ? `, ${count} task${count === 1 ? '' : 's'}` : ''}`}
              className={cn(
                'relative flex min-h-11 flex-col items-center justify-center rounded-lg border text-xs font-semibold transition-colors duration-150 cursor-pointer',
                isSelected
                  ? 'border-[var(--border)] bg-[#F2A61D] text-[var(--text)]'
                  : isToday
                    ? 'border-[#F2A61D]/60 bg-[var(--surface-muted)] text-[var(--text)]'
                    : 'border-transparent text-[var(--text)] hover:bg-[var(--surface-muted)]',
              )}
            >
              <span className="tabular-nums">{dayNum}</span>
              {count > 0 && (
                <span
                  className={cn(
                    'mt-0.5 h-1.5 w-1.5 rounded-full',
                    isSelected ? 'bg-[var(--text)]' : 'bg-[#F2A61D]',
                  )}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-4 space-y-2.5 border-t border-[var(--border)] pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[var(--text-muted)]">
            {formatReadableDate(selectedDate)} · {selectedTasks.length} task
            {selectedTasks.length === 1 ? '' : 's'}
          </p>
        </div>

        {selectedTasks.length > 0 && (
          <ul className="space-y-1.5">
            {selectedTasks.map((task) => (
              <li
                key={task.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-muted)] px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[var(--text)]">{task.title}</p>
                  {task.start_time && (
                    <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                      {task.start_time}
                      {task.end_time ? `–${task.end_time}` : ''}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleExportIcs(task)}
                  aria-label={`Download calendar file for ${task.title}`}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text)] hover:opacity-90 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  .ics
                </button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleQuickAdd} className="flex gap-2">
          <Input
            id="calendar-quick-task"
            name="calendarTaskTitle"
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder={`Add task for ${selectedDate}…`}
            aria-label="Add task for selected date"
          />
          <Button type="submit" size="sm" disabled={createTask.isPending || !newTaskTitle.trim()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add
          </Button>
        </form>
      </div>
    </section>
  );
}
