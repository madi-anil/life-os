import { useEffect, useState } from 'react';
import { CalendarArrowUp, Check, Clock, Flame, Ban } from 'lucide-react';
import { toast } from 'sonner';
import { todayInTz } from '@life-os/shared';
import { api } from '../api/client.js';
import {
  useCarryOver,
  useCreateIckEvent,
  useDeleteIckPledge,
  useLogHabit,
  useMoveTaskStatus,
  useUpdateTask,
} from '../hooks/useQueries.js';
import {
  clearFlashcardSeenToday,
  markFlashcardSeenToday,
  shouldCheckCarryOver,
  snoozeFlashcardUntilEvening,
} from '../lib/flashcard.js';
import { Button, ResponsiveSheet } from './ui/primitives.jsx';
import { formatReadableDate } from '../lib/utils.js';

export function CarryOverFlashcard({ user }) {
  const today = todayInTz(new Date(), 'Asia/Kolkata');
  const [eligible] = useState(() => shouldCheckCarryOver({ todayStr: today }));
  const [open, setOpen] = useState(false);
  const [dismissedIds, setDismissedIds] = useState(() => ({
    tasks: new Set(),
    habits: new Set(),
    icks: new Set(),
  }));

  const carryQuery = useCarryOver({ enabled: Boolean(user && eligible) });
  const updateTask = useUpdateTask();
  const moveTaskStatus = useMoveTaskStatus();
  const logHabit = useLogHabit();
  const createIckEvent = useCreateIckEvent();
  const deleteIckPledge = useDeleteIckPledge();

  const data = carryQuery.data;
  const yesterday = data?.yesterday || '';

  useEffect(() => {
    if (!eligible || !data) return;
    if (data.total_count === 0) {
      markFlashcardSeenToday(today);
      setOpen(false);
    } else {
      setOpen(true);
    }
  }, [eligible, data, today]);

  const tasks = (data?.tasks || []).filter((t) => !dismissedIds.tasks.has(t.id));
  const habits = (data?.habits || []).filter((h) => !dismissedIds.habits.has(h.id));
  const icks = (data?.icks || []).filter((i) => !dismissedIds.icks.has(i.id));
  const remainingCount = tasks.length + habits.length + icks.length;

  useEffect(() => {
    if (open && data && data.total_count > 0 && remainingCount === 0) {
      markFlashcardSeenToday(today);
      setOpen(false);
    }
  }, [open, data, remainingCount, today]);

  function hideItem(group, id) {
    setDismissedIds((prev) => {
      const next = new Set(prev[group]);
      next.add(id);
      return { ...prev, [group]: next };
    });
  }

  function restoreItem(group, id) {
    clearFlashcardSeenToday();
    setDismissedIds((prev) => {
      const next = new Set(prev[group]);
      next.delete(id);
      return { ...prev, [group]: next };
    });
    setOpen(true);
  }

  async function handleMoveTaskToToday(task) {
    hideItem('tasks', task.id);
    try {
      await updateTask.mutateAsync({
        id: task.id,
        task_date: today,
        start_time: null,
        end_time: null,
      });
      toast.success(`Moved "${task.title}" to Today`, {
        action: {
          label: 'Undo',
          onClick: () => {
            restoreItem('tasks', task.id);
            updateTask.mutate({
              id: task.id,
              task_date: task.task_date,
              start_time: task.start_time,
              end_time: task.end_time,
            });
          },
        },
      });
    } catch (err) {
      restoreItem('tasks', task.id);
      toast.error(err.message || 'Could not move task');
    }
  }

  async function handleMarkTaskDone(task) {
    hideItem('tasks', task.id);
    const prevStatus = task.status;
    try {
      if (task.on_board && prevStatus === 'TODO') {
        await updateTask.mutateAsync({ id: task.id, on_board: false });
      }
      await moveTaskStatus.mutateAsync({ id: task.id, status: 'DONE' });
      toast.success(`Marked "${task.title}" done`, {
        action: {
          label: 'Undo',
          onClick: async () => {
            restoreItem('tasks', task.id);
            await api.patch(`/api/tasks/${task.id}/status`, { status: prevStatus });
            if (task.on_board && prevStatus === 'TODO') {
              await api.patch(`/api/tasks/${task.id}`, { on_board: true });
            }
            carryQuery.refetch();
          },
        },
      });
    } catch (err) {
      restoreItem('tasks', task.id);
      toast.error(err.message || 'Could not mark task done');
    }
  }

  async function handleMarkHabitDone(habit) {
    hideItem('habits', habit.id);
    try {
      await logHabit.mutateAsync({ id: habit.id, date: yesterday, status: 'DONE' });
      toast.success(`Logged "${habit.title}" for yesterday`, {
        action: {
          label: 'Undo',
          onClick: () => {
            restoreItem('habits', habit.id);
            logHabit.mutate({ id: habit.id, date: yesterday, status: null });
          },
        },
      });
    } catch (err) {
      restoreItem('habits', habit.id);
      toast.error(err.message || 'Could not update habit');
    }
  }

  async function handlePledgeIck(ick) {
    hideItem('icks', ick.id);
    try {
      await createIckEvent.mutateAsync({
        id: ick.id,
        event_type: 'PLEDGE',
        event_date: yesterday,
      });
      toast.success(`Pledged "${ick.title}" for yesterday`, {
        action: {
          label: 'Undo',
          onClick: () => {
            restoreItem('icks', ick.id);
            deleteIckPledge.mutate({ id: ick.id, date: yesterday });
          },
        },
      });
    } catch (err) {
      restoreItem('icks', ick.id);
      toast.error(err.message || 'Could not update ick pledge');
    }
  }

  function handleDismiss() {
    markFlashcardSeenToday(today);
    setOpen(false);
  }

  function handleSnooze() {
    snoozeFlashcardUntilEvening(today);
    setOpen(false);
    toast.success('Carry-over flashcard snoozed until 6:00 PM IST');
  }

  if (!open || remainingCount === 0) {
    return null;
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleDismiss();
      }}
      title="Yesterday’s carry-over"
      description={`${formatReadableDate(yesterday)} · ${remainingCount} item${remainingCount === 1 ? '' : 's'} left open`}
    >
      <div className="space-y-4" data-testid="carry-over-flashcard">
        {tasks.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
              <CalendarArrowUp className="h-3.5 w-3.5 text-[#F2A61D]" aria-hidden="true" />
              Tasks
            </p>
            <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text)]">{task.title}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {task.duration_min}m · {task.energy_level} energy
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => handleMoveTaskToToday(task)}>
                      Move to Today
                    </Button>
                    <Button size="sm" variant="leaf" onClick={() => handleMarkTaskDone(task)}>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Mark Done
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {habits.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
              <Flame className="h-3.5 w-3.5 text-[#F2A61D]" aria-hidden="true" />
              Habits not logged yesterday
            </p>
            <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
              {habits.map((habit) => (
                <li key={habit.id} className="flex items-center justify-between gap-3 p-3">
                  <p className="min-w-0 truncate text-sm font-medium text-[var(--text)]">
                    {habit.title}
                  </p>
                  <Button size="sm" variant="leaf" onClick={() => handleMarkHabitDone(habit)}>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark Done
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {icks.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
              <Ban className="h-3.5 w-3.5 text-[var(--rose-text)]" aria-hidden="true" />
              Unpledged icks yesterday
            </p>
            <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
              {icks.map((ick) => (
                <li
                  key={ick.id}
                  className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text)]">{ick.title}</p>
                    <p className="truncate text-xs text-[var(--text-muted)]">{ick.counter_goal}</p>
                  </div>
                  <Button size="sm" variant="leaf" onClick={() => handlePledgeIck(ick)}>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark Done
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          <Button variant="outline" onClick={handleSnooze}>
            <Clock className="h-4 w-4" aria-hidden="true" />
            Snooze until evening
          </Button>
          <Button variant="ghost" onClick={handleDismiss}>
            Dismiss
          </Button>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
