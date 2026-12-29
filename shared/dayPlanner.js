import { DEFAULT_TIMEZONE, isValidDateString, todayInTz } from './dates.js';

const DEFAULT_START_MIN = 540; // 09:00
const DEFAULT_UNTIL_MIN = 1260; // 21:00
const DEFAULT_END_OF_DAY_MIN = 1380; // 23:00
const DEFAULT_DURATION_MIN = 30;
const DAY_MS = 86400000;

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function readBlockStart(block) {
  if (!block || typeof block !== 'object') return null;
  return toFiniteNumber(block.startMin ?? block.start_min);
}

function readBlockEnd(block) {
  if (!block || typeof block !== 'object') return null;
  return toFiniteNumber(block.endMin ?? block.end_min);
}

function readBlockDuration(block) {
  if (!block || typeof block !== 'object') return DEFAULT_DURATION_MIN;
  const explicit = toFiniteNumber(block.durationMin ?? block.duration_min);
  if (explicit !== null && explicit > 0) return explicit;
  const start = readBlockStart(block);
  const end = readBlockEnd(block);
  if (start !== null && end !== null && end > start) {
    return end - start;
  }
  return DEFAULT_DURATION_MIN;
}

function normalizeInterval(block) {
  const start = readBlockStart(block);
  let end = readBlockEnd(block);
  if (start === null) return null;
  if (end === null) {
    const duration = toFiniteNumber(block?.durationMin ?? block?.duration_min);
    if (duration !== null && duration > 0) {
      end = start + duration;
    }
  }
  if (end === null || end <= start) return null;
  return { startMin: start, endMin: end };
}

function cloneBlock(block) {
  return block && typeof block === 'object' ? { ...block } : block;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function utcDayIndex(year, month, day) {
  return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
}

function resolveYearlyOccurrence(year, month, day) {
  if (month === 2 && day === 29 && !isLeapYear(year)) {
    return { year, month: 2, day: 28 };
  }
  return { year, month, day };
}

function comparePlacedEntries(a, b) {
  const aStart = readBlockStart(a.block);
  const bStart = readBlockStart(b.block);
  const aKey = aStart ?? Number.POSITIVE_INFINITY;
  const bKey = bStart ?? Number.POSITIVE_INFINITY;
  if (aKey !== bKey) return aKey - bKey;
  const aEnd = readBlockEnd(a.block) ?? Number.POSITIVE_INFINITY;
  const bEnd = readBlockEnd(b.block) ?? Number.POSITIVE_INFINITY;
  if (aEnd !== bEnd) return aEnd - bEnd;
  return a.index - b.index;
}

function buildPinnedOccupied(lockedEntries, fixedBlocks) {
  const occupied = [];
  for (const fixed of Array.isArray(fixedBlocks) ? fixedBlocks : []) {
    const interval = normalizeInterval(fixed);
    if (interval) occupied.push(interval);
  }
  for (const entry of lockedEntries) {
    const interval = normalizeInterval(entry.block);
    if (interval) occupied.push(interval);
  }
  return occupied;
}

/**
 * Normalizes `{ startMin, endMin }` blocks, sorts them, and returns the earliest
 * `startMin` in `[fromMin, untilMin - durationMin]` that does not overlap any block,
 * or `null` if no gap fits.
 */
export function firstGap(
  blocks = [],
  durationMin = DEFAULT_DURATION_MIN,
  fromMin = DEFAULT_START_MIN,
  untilMin = DEFAULT_UNTIL_MIN,
) {
  const dur = toFiniteNumber(durationMin);
  const startBound = toFiniteNumber(fromMin);
  const endBound = toFiniteNumber(untilMin);

  if (dur === null || dur < 0 || startBound === null || endBound === null) {
    return null;
  }
  if (startBound + dur > endBound) {
    return null;
  }

  const intervals = [];
  for (const block of Array.isArray(blocks) ? blocks : []) {
    const interval = normalizeInterval(block);
    if (!interval) continue;
    if (interval.endMin <= startBound || interval.startMin >= endBound) continue;
    intervals.push(interval);
  }

  intervals.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

  let cursor = startBound;
  for (const interval of intervals) {
    if (interval.endMin <= cursor) continue;
    if (cursor + dur <= interval.startMin) {
      return cursor;
    }
    cursor = Math.max(cursor, interval.endMin);
    if (cursor + dur > endBound) {
      return null;
    }
  }

  return cursor + dur <= endBound ? cursor : null;
}

/**
 * Keeps locked (`block.locked === true`) and `fixedBlocks` pinned exactly where they are,
 * placing movable blocks without overlapping fixed/locked or previously placed blocks
 * (preserving input order and duration). Items that cannot fit before `endOfDayMin` move to `overflow`.
 */
export function settleBlocks(
  blocks = [],
  nowMin = DEFAULT_START_MIN,
  fixedBlocks = [],
  endOfDayMin = DEFAULT_END_OF_DAY_MIN,
) {
  const source = Array.isArray(blocks) ? blocks : [];
  const startNow = toFiniteNumber(nowMin) ?? DEFAULT_START_MIN;
  const dayEnd = toFiniteNumber(endOfDayMin) ?? DEFAULT_END_OF_DAY_MIN;

  const lockedEntries = [];
  const movableEntries = [];

  for (let index = 0; index < source.length; index += 1) {
    const raw = source[index];
    if (!raw || typeof raw !== 'object') continue;
    const cloned = cloneBlock(raw);
    if (cloned.locked === true) {
      lockedEntries.push({ block: cloned, index });
    } else {
      movableEntries.push({ block: cloned, index });
    }
  }

  const occupied = buildPinnedOccupied(lockedEntries, fixedBlocks);
  const placedEntries = [...lockedEntries];
  const overflow = [];
  let cursor = startNow;

  for (const entry of movableEntries) {
    const duration = readBlockDuration(entry.block);
    const originalStart = readBlockStart(entry.block);
    const earliest = originalStart !== null ? Math.max(cursor, originalStart) : cursor;
    const slotStart = firstGap(occupied, duration, earliest, dayEnd);

    if (slotStart === null) {
      overflow.push(cloneBlock(entry.block));
      continue;
    }

    const slotEnd = slotStart + duration;
    const settled = {
      ...entry.block,
      startMin: slotStart,
      endMin: slotEnd,
    };
    placedEntries.push({ block: settled, index: entry.index });
    occupied.push({ startMin: slotStart, endMin: slotEnd });
    cursor = slotEnd;
  }

  placedEntries.sort(comparePlacedEntries);
  return {
    blocks: placedEntries.map((entry) => entry.block),
    overflow,
  };
}

/**
 * Extends the active/current movable block (or starts shifting from `nowMin`) by `shiftMin`,
 * slides subsequent movable blocks forward without ever moving locked or fixed blocks,
 * collects anything pushed past `endOfDayMin` into `overflow`, and returns a `snapshot`
 * copy of the original `blocks` for 1-click Undo.
 */
export function runLate(
  blocks = [],
  shiftMin = DEFAULT_DURATION_MIN,
  nowMin = DEFAULT_START_MIN,
  fixedBlocks = [],
  endOfDayMin = DEFAULT_END_OF_DAY_MIN,
) {
  const source = Array.isArray(blocks) ? blocks : [];
  const snapshot = source.map(cloneBlock);
  const rawShift = toFiniteNumber(shiftMin);
  const shift = rawShift !== null ? Math.max(0, rawShift) : DEFAULT_DURATION_MIN;
  const startNow = toFiniteNumber(nowMin) ?? DEFAULT_START_MIN;
  const dayEnd = toFiniteNumber(endOfDayMin) ?? DEFAULT_END_OF_DAY_MIN;

  if (shift === 0) {
    return {
      blocks: source.map(cloneBlock),
      overflow: [],
      snapshot,
    };
  }

  const lockedEntries = [];
  const movableEntries = [];

  for (let index = 0; index < source.length; index += 1) {
    const raw = source[index];
    if (!raw || typeof raw !== 'object') continue;
    const cloned = cloneBlock(raw);
    if (cloned.locked === true) {
      lockedEntries.push({ block: cloned, index });
    } else {
      movableEntries.push({ block: cloned, index });
    }
  }

  movableEntries.sort(comparePlacedEntries);

  const pinnedIntervals = buildPinnedOccupied(lockedEntries, fixedBlocks);
  const occupied = [...pinnedIntervals];
  const placedEntries = [...lockedEntries];
  const overflow = [];

  // Find the earliest active movable block spanning nowMin.
  const activePos = movableEntries.findIndex((entry) => {
    const start = readBlockStart(entry.block);
    const end = readBlockEnd(entry.block);
    return start !== null && end !== null && start <= startNow && startNow < end;
  });

  let cursor = startNow + shift;
  let toShift = [];

  if (activePos !== -1) {
    const activeEntry = movableEntries[activePos];
    const activeStart = readBlockStart(activeEntry.block);
    const activeEnd = readBlockEnd(activeEntry.block);
    const desiredEnd = activeEnd + shift;

    // Never let an extended active block intrude into an upcoming fixed or locked block.
    let nextPinnedStart = Number.POSITIVE_INFINITY;
    for (const pinned of pinnedIntervals) {
      if (pinned.endMin > activeEnd && pinned.startMin < desiredEnd) {
        nextPinnedStart = Math.min(nextPinnedStart, Math.max(activeEnd, pinned.startMin));
      }
    }
    const extendedEnd = Math.min(desiredEnd, nextPinnedStart);

    if (extendedEnd > dayEnd) {
      overflow.push(cloneBlock(activeEntry.block));
    } else {
      const extended = {
        ...activeEntry.block,
        startMin: activeStart,
        endMin: extendedEnd,
      };
      placedEntries.push({ block: extended, index: activeEntry.index });
      occupied.push({ startMin: activeStart, endMin: extendedEnd });
    }

    cursor = Math.max(cursor, desiredEnd);

    for (let i = 0; i < movableEntries.length; i += 1) {
      if (i === activePos) continue;
      const entry = movableEntries[i];
      const entryStart = readBlockStart(entry.block);
      if (entryStart === null || entryStart >= activeStart) {
        toShift.push(entry);
      } else {
        placedEntries.push(entry);
      }
    }
  } else {
    for (const entry of movableEntries) {
      const entryStart = readBlockStart(entry.block);
      const entryEnd = readBlockEnd(entry.block);
      if (entryEnd !== null && entryEnd <= startNow) {
        placedEntries.push(entry);
      } else if (entryStart !== null && entryStart < startNow && entryEnd === null) {
        placedEntries.push(entry);
      } else {
        toShift.push(entry);
      }
    }
  }

  for (const entry of toShift) {
    const duration = readBlockDuration(entry.block);
    const originalStart = readBlockStart(entry.block);
    const desiredStart = originalStart !== null ? Math.max(cursor, originalStart + shift) : cursor;
    const slotStart = firstGap(occupied, duration, desiredStart, dayEnd);

    if (slotStart === null) {
      overflow.push(cloneBlock(entry.block));
      continue;
    }

    const slotEnd = slotStart + duration;
    const shifted = {
      ...entry.block,
      startMin: slotStart,
      endMin: slotEnd,
    };
    placedEntries.push({ block: shifted, index: entry.index });
    occupied.push({ startMin: slotStart, endMin: slotEnd });
    cursor = slotEnd;
  }

  placedEntries.sort(comparePlacedEntries);
  return {
    blocks: placedEntries.map((entry) => entry.block),
    overflow,
    snapshot,
  };
}

/**
 * Computes days until an important day using strict `YYYY-MM-DD` UTC integer math.
 * - When `recurringYearly` is true, compares `MM-DD` against `todayISO` (mapping Feb 29 -> Feb 28
 *   in non-leap years such as 2027) and wraps to next year once passed; returns `0` or a positive integer.
 * - When `recurringYearly` is false, returns the signed delta (`negative` past, `0` today, `positive` future).
 * Returns `null` if either date string is invalid.
 */
export function daysUntilImportantDay(dayDateStr, todayISO, recurringYearly = true) {
  if (!isValidDateString(dayDateStr)) return null;

  const todayStr =
    todayISO === undefined || todayISO === null || todayISO === ''
      ? todayInTz(new Date(), DEFAULT_TIMEZONE)
      : todayISO instanceof Date
        ? todayInTz(todayISO, DEFAULT_TIMEZONE)
        : todayISO;

  if (!isValidDateString(todayStr)) return null;

  const [dy, dm, dd] = dayDateStr.split('-').map(Number);
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const todayIdx = utcDayIndex(ty, tm, td);

  if (!recurringYearly) {
    return utcDayIndex(dy, dm, dd) - todayIdx;
  }

  let next = resolveYearlyOccurrence(ty, dm, dd);
  let delta = utcDayIndex(next.year, next.month, next.day) - todayIdx;
  if (delta < 0) {
    next = resolveYearlyOccurrence(ty + 1, dm, dd);
    delta = utcDayIndex(next.year, next.month, next.day) - todayIdx;
  }
  return delta;
}
