import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Download, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { monthDateBounds, monthInTz } from '@life-os/shared';
import { useCreateTask, useTasksList } from '../../hooks/useQueries.js';
import { downloadTaskIcs } from '../../lib/icsExport.js';
import { cn, formatMonthLabel, formatReadableDate, newUuid } from '../../lib/utils.js';
import { Button, Input } from '../ui/primitives.jsx';

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function dotCountForTasks(count) {
  if (count >= 5) return 3;
  if (count >= 3) return 2;
  if (count >= 1) return 1;
  return 0;
}

function dotColorForTasks(count, isSelected) {
  if (isSelected) return '#14213D';
  if (count >= 5) return '#D6455D';
  if (count >= 3) return '#F2A61D';
  if (count >= 1) return '#2F9E74';
  return 'var(--text-muted)';
}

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
  const currentMonth = today ? today.slice(0, 7) : monthInTz(new Date());
  const [viewMonth, setViewMonth] = useState(currentMonth);
  const [selectedDate, setSelectedDate] = useState(today);
  const [newTaskTitle, setNewTaskTitle] = useState('');

  useEffect(() => {
    setSelectedDate((prev) => {
      if (prev && prev.startsWith(viewMonth)) return prev;
      return viewMonth === currentMonth ? today : `${viewMonth}-01`;
    });
  }, [viewMonth, currentMonth, today]);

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
        id: newUuid(),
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
    <section aria-label="Compact Calendar" className="frosted-card rounded-2xl p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-[var(--text)] transition-opacity duration-200">
            {formatMonthLabel(viewMonth)}
          </h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setViewMonth((m) => shiftMonth(m, -1))}
            aria-label="Previous month"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMonth(currentMonth);
              setSelectedDate(today);
            }}
            className="min-h-11 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--text)] transition-colors duration-150 hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setViewMonth((m) => shiftMonth(m, 1))}
            aria-label="Next month"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {monthTasksQuery.isError && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D6455D]/30 bg-[#D6455D]/10 px-3 py-2 text-xs">
          <span className="font-medium text-[var(--rose-text)]">
            Could not load calendar tasks.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => monthTasksQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      )}

      <div
        key={viewMonth}
        className="grid grid-cols-7 gap-1 text-center transition-opacity duration-200"
      >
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
          const dots = dotCountForTasks(count);
          const dotColor = dotColorForTasks(count, isSelected);
          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => setSelectedDate(dateStr)}
              aria-pressed={isSelected}
              aria-label={`${formatReadableDate(dateStr)}${count ? `, ${count} task${count === 1 ? '' : 's'}` : ''}`}
              className={cn(
                'relative flex min-h-11 flex-col items-center justify-center rounded-lg border text-xs font-semibold transition-all duration-200 cursor-pointer',
                isSelected
                  ? 'border-[#F2A61D] bg-[#F2A61D] text-[#14213D] ring-2 ring-[#F2A61D]/35 shadow-[0_0_16px_-3px_rgba(242,166,29,0.55)]'
                  : isToday
                    ? 'border-[#F2A61D]/70 bg-[var(--surface-muted)] text-[var(--text)] ring-2 ring-[#F2A61D]/30 shadow-[0_0_14px_-4px_rgba(242,166,29,0.45)]'
                    : 'border-transparent text-[var(--text)] hover:bg-[var(--surface-muted)]',
              )}
            >
              <span className="tabular-nums">{dayNum}</span>
              {dots > 0 && (
                <div className="mt-1 flex gap-1" aria-hidden="true">
                  {Array.from({ length: dots }).map((_, i) => (
                    <span
                      key={i}
                      className="h-1.5 w-1.5 rounded-full transition-transform duration-150"
                      style={{ backgroundColor: dotColor }}
                    />
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-4 space-y-2.5 border-t border-[var(--border)] pt-3 transition-all duration-200">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
            {formatReadableDate(selectedDate)} · {selectedTasks.length} task
            {selectedTasks.length === 1 ? '' : 's'}
          </p>
        </div>

        {selectedTasks.length > 0 && (
          <ul className="space-y-1.5">
            {selectedTasks.map((task) => (
              <li
                key={task.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-muted)] px-3 py-2 text-sm transition-colors duration-150"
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
