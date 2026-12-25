import { minutesToTime, timeToMinutes } from '@life-os/shared';

const DAY_START = 9 * 60; // 09:00
const MORNING_END = 12 * 60; // 12:00
const MIDDAY_END = 17 * 60; // 17:00
const DAY_END = 21 * 60; // 21:00

const ENERGY_RANK = {
  high: 0,
  medium: 1,
  low: 2,
};

function roundUpTo15(mins) {
  return Math.ceil(mins / 15) * 15;
}

function mergeIntervals(intervals) {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged = [sorted[0]];
  for (let i = 1; i < sorted.length; i += 1) {
    const cur = sorted[i];
    const last = merged[merged.length - 1];
    if (cur.start <= last.end) {
      last.end = Math.max(last.end, cur.end);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

function computeFreeSlots(busyIntervals, windowStart, windowEnd) {
  const merged = mergeIntervals(
    busyIntervals
      .map((b) => ({
        start: Math.max(windowStart, b.start),
        end: Math.min(windowEnd, b.end),
      }))
      .filter((b) => b.end > b.start),
  );

  const free = [];
  let cursor = windowStart;
  for (const block of merged) {
    if (block.start > cursor) {
      free.push({ start: cursor, end: block.start });
    }
    cursor = Math.max(cursor, block.end);
  }
  if (cursor < windowEnd) {
    free.push({ start: cursor, end: windowEnd });
  }
  return free;
}

function preferredWindow(energy) {
  if (energy === 'high') return [DAY_START, MORNING_END];
  if (energy === 'medium') return [MORNING_END, MIDDAY_END];
  return [MIDDAY_END, DAY_END];
}

function tryAllocate(freeSlots, duration, minStart, maxEnd) {
  for (let i = 0; i < freeSlots.length; i += 1) {
    const slot = freeSlots[i];
    const start = Math.max(slot.start, minStart);
    const endLimit = Math.min(slot.end, maxEnd);
    if (endLimit - start >= duration) {
      const end = start + duration;
      const replacement = [];
      if (start > slot.start) replacement.push({ start: slot.start, end: start });
      if (end < slot.end) replacement.push({ start: end, end: slot.end });
      freeSlots.splice(i, 1, ...replacement);
      return { start, end };
    }
  }
  return null;
}

/**
 * Pure day planner. Never overlaps with already-scheduled tasks.
 * Places high energy tasks in the morning, medium midday, low later.
 */
export function planDay({ date, tasks, nowMinutes = null, isToday = false }) {
  const windowStart =
    isToday && typeof nowMinutes === 'number'
      ? Math.max(DAY_START, roundUpTo15(nowMinutes))
      : DAY_START;

  const busy = [];
  const candidates = [];

  for (const task of tasks) {
    if (task.status === 'DONE') continue;
    const isScheduledForDate =
      task.task_date === date && task.start_time && task.end_time;
    if (isScheduledForDate) {
      busy.push({
        start: timeToMinutes(task.start_time),
        end: timeToMinutes(task.end_time),
      });
    } else if (!task.start_time) {
      candidates.push(task);
    }
  }

  candidates.sort((a, b) => {
    // Prefer tasks already assigned to this date over inbox tasks.
    const aToday = a.task_date === date ? 0 : 1;
    const bToday = b.task_date === date ? 0 : 1;
    if (aToday !== bToday) return aToday - bToday;
    const energyDiff = (ENERGY_RANK[a.energy_level] ?? 1) - (ENERGY_RANK[b.energy_level] ?? 1);
    if (energyDiff !== 0) return energyDiff;
    return (b.duration_min || 30) - (a.duration_min || 30);
  });

  const freeSlots = windowStart < DAY_END ? computeFreeSlots(busy, windowStart, DAY_END) : [];
  const placements = [];
  const unplaced = [];

  for (const task of candidates) {
    const duration = Math.max(5, Math.min(720, Number(task.duration_min) || 30));
    const [prefStart, prefEnd] = preferredWindow(task.energy_level);

    // Try preferred energy window first, then fall back to any open slot in the day.
    let slot = tryAllocate(freeSlots, duration, prefStart, prefEnd);
    if (!slot) {
      slot = tryAllocate(freeSlots, duration, windowStart, DAY_END);
    }

    if (slot) {
      placements.push({
        id: task.id,
        title: task.title,
        energy_level: task.energy_level,
        duration_min: duration,
        task_date: date,
        start_time: minutesToTime(slot.start),
        end_time: minutesToTime(slot.end),
        previous: {
          task_date: task.task_date ?? null,
          start_time: task.start_time ?? null,
          end_time: task.end_time ?? null,
        },
      });
    } else {
      unplaced.push({
        id: task.id,
        title: task.title,
        duration_min: duration,
        energy_level: task.energy_level,
      });
    }
  }

  return { date, placements, unplaced };
}

/**
 * Checks whether any two scheduled blocks on the same date overlap.
 */
export function findScheduleOverlaps(blocks) {
  const byDate = new Map();
  for (const block of blocks) {
    if (!block.task_date || !block.start_time || !block.end_time) continue;
    const list = byDate.get(block.task_date) || [];
    list.push({
      id: block.id,
      title: block.title || block.id,
      start: timeToMinutes(block.start_time),
      end: timeToMinutes(block.end_time),
    });
    byDate.set(block.task_date, list);
  }

  const overlaps = [];
  for (const [date, list] of byDate.entries()) {
    list.sort((a, b) => a.start - b.start || a.end - b.end);
    for (let i = 1; i < list.length; i += 1) {
      const prev = list[i - 1];
      const cur = list[i];
      if (cur.start < prev.end) {
        overlaps.push({ date, first: prev.title, second: cur.title });
      }
    }
  }
  return overlaps;
}
