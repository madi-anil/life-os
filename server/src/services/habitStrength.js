import { MIN_HABIT_LOG_DATE, addDaysToDateString } from '@life-os/shared';

/**
 * Computes 0-100% anti-fragile Habit Strength using exponential smoothing:
 * - DONE moves strength toward 100%: s = s + alphaDone * (1 - s)
 * - FROZEN preserves strength without penalty
 * - Missing day strictly before todayStr dips gently: s = s * (1 - alphaMiss)
 * - Missing todayStr incurs no penalty yet (day in progress)
 */
export function computeHabitStrength({
  logs = [],
  startDate,
  todayStr,
  alphaDone = 0.2,
  alphaMiss = 0.1,
}) {
  if (!todayStr) return 0;

  const logMap = new Map();
  if (logs instanceof Map) {
    for (const [date, status] of logs.entries()) {
      logMap.set(date, status);
    }
  } else if (Array.isArray(logs)) {
    for (const entry of logs) {
      if (entry?.log_date && entry?.status) {
        logMap.set(entry.log_date, entry.status);
      }
    }
  } else if (logs && typeof logs === 'object') {
    for (const [date, status] of Object.entries(logs)) {
      logMap.set(date, status);
    }
  }

  let effectiveStart = startDate && startDate > MIN_HABIT_LOG_DATE ? startDate : MIN_HABIT_LOG_DATE;
  if (effectiveStart > todayStr) {
    effectiveStart = todayStr;
  }

  let s = 0;
  for (let d = effectiveStart; d <= todayStr; d = addDaysToDateString(d, 1)) {
    const status = logMap.get(d);
    if (status === 'DONE') {
      s = s + alphaDone * (1 - s);
    } else if (status === 'FROZEN') {
      // Preserves current strength without penalty.
    } else if (d < todayStr) {
      s = s * (1 - alphaMiss);
    }
  }

  return Math.round(Math.max(0, Math.min(100, s * 100)));
}
