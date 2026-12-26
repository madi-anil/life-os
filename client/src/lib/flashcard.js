import { DEFAULT_TIMEZONE, minutesNowInTz } from '@life-os/shared';

export const FLASHCARD_DATE_KEY = 'lifeos_flashcard_date';
export const FLASHCARD_SNOOZE_KEY = 'lifeos_flashcard_snooze_until';
export const FLASHCARD_EVENING_HOUR = 18;

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  return window.localStorage || null;
}

export function shouldCheckCarryOver({
  todayStr,
  now = new Date(),
  timeZone = DEFAULT_TIMEZONE,
  storage,
} = {}) {
  if (!todayStr) return false;
  try {
    const store = resolveStorage(storage);
    if (!store) return true;
    if (store.getItem(FLASHCARD_DATE_KEY) === todayStr) {
      return false;
    }
    const snoozedForDate = store.getItem(FLASHCARD_SNOOZE_KEY);
    if (snoozedForDate === todayStr) {
      const nowMins = minutesNowInTz(now instanceof Date ? now : new Date(now), timeZone);
      if (nowMins < FLASHCARD_EVENING_HOUR * 60) {
        return false;
      }
    }
    return true;
  } catch {
    return true;
  }
}

export function markFlashcardSeenToday(todayStr, storage) {
  if (!todayStr) return;
  try {
    const store = resolveStorage(storage);
    if (!store) return;
    store.setItem(FLASHCARD_DATE_KEY, todayStr);
    store.removeItem?.(FLASHCARD_SNOOZE_KEY);
  } catch {
    // Ignore storage errors (private browsing).
  }
}

export function snoozeFlashcardUntilEvening(todayStr, storage) {
  if (!todayStr) return;
  try {
    const store = resolveStorage(storage);
    if (!store) return;
    store.setItem(FLASHCARD_SNOOZE_KEY, todayStr);
  } catch {
    // Ignore storage errors (private browsing).
  }
}

export function clearFlashcardSeenToday(storage) {
  try {
    const store = resolveStorage(storage);
    if (!store) return;
    store.removeItem?.(FLASHCARD_DATE_KEY);
    store.removeItem?.(FLASHCARD_SNOOZE_KEY);
  } catch {
    // Ignore storage errors (private browsing).
  }
}
