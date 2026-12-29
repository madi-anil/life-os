import {
  DEFAULT_TIMEZONE,
  DEFAULT_VIBE_PREFS,
  VIBE_FREQUENCIES,
  VIBE_PERSONALITIES,
  getAbsenceTier,
  isValidHHMM,
  normalizeTimeString,
  todayInTz,
} from '@life-os/shared';
import { getSyncMeta, setSyncMeta } from './offlineDb.js';

export const PRESENCE_STORAGE_KEY = 'lifeos_presence_v1';
export const PRESENCE_SYNC_META_KEY = 'vibe_presence';
export const VIBE_PREFS_STORAGE_KEY = 'lifeos_vibe_prefs';
export const PRESENCE_UPDATED_EVENT = 'lifeos:presence-updated';

const MS_PER_DAY = 86400000;

let latestSnapshot = null;

function notifyPresenceUpdated() {
  if (typeof globalThis !== 'undefined' && typeof globalThis.dispatchEvent === 'function') {
    try {
      globalThis.dispatchEvent(new Event(PRESENCE_UPDATED_EVENT));
    } catch {
      // Ignore environments without Event constructor.
    }
  }
}

function getLocalStorage() {
  if (typeof globalThis === 'undefined') return null;
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function normalizeRoute(rawPath) {
  if (typeof rawPath !== 'string') return '/today';
  const stripped = rawPath.trim().split('?')[0].split('#')[0].replace(/\/+$/, '');
  if (!stripped) return '/today';
  return stripped.startsWith('/') ? stripped : `/${stripped}`;
}

function readJsonStorage(key) {
  const storage = getLocalStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeJsonStorage(key, value) {
  const storage = getLocalStorage();
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function parseIsoDayUtc(dateInput) {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return null;
  const isoDay = todayInTz(dt, DEFAULT_TIMEZONE);
  const [y, m, d] = isoDay.split('-').map(Number);
  return { isoDay, utcMs: Date.UTC(y, m - 1, d) };
}

/**
 * Computes elapsed whole calendar days between `lastOpenedAt` and `now` in `Asia/Kolkata`.
 */
export function computeAbsenceDays(lastOpenedAt, now = new Date()) {
  if (!lastOpenedAt) return 0;
  const prevDay = parseIsoDayUtc(lastOpenedAt);
  const currDay = parseIsoDayUtc(now);
  if (!prevDay || !currDay) return 0;
  return Math.max(0, Math.round((currDay.utcMs - prevDay.utcMs) / MS_PER_DAY));
}

function buildEmptySnapshot() {
  return {
    previousOpenedAt: null,
    lastOpenedAt: null,
    lastRoute: '/today',
    entryRoute: '/today',
    absenceDays: 0,
    absenceTier: 'none',
  };
}

/**
 * Returns the latest presence snapshot synchronously without mutating timestamps.
 * Preserves the arrival gap calculated on mount even after `lastOpenedAt` is updated to now.
 */
export function readPresenceSnapshot(now = new Date()) {
  const stored = readJsonStorage(PRESENCE_STORAGE_KEY);

  if (
    latestSnapshot &&
    (!stored?.lastOpenedAt || stored.lastOpenedAt === latestSnapshot.lastOpenedAt)
  ) {
    return { ...latestSnapshot };
  }

  if (!stored) {
    return buildEmptySnapshot();
  }

  const storedOpenedAt = typeof stored.lastOpenedAt === 'string' ? stored.lastOpenedAt : null;
  const computedDays = storedOpenedAt ? computeAbsenceDays(storedOpenedAt, now) : 0;
  const hasStoredGap =
    computedDays === 0 &&
    Number.isFinite(Number(stored.absenceDays)) &&
    Number(stored.absenceDays) >= 0;
  const absenceDays = hasStoredGap ? Math.trunc(Number(stored.absenceDays)) : computedDays;

  return {
    previousOpenedAt:
      typeof stored.previousOpenedAt === 'string' ? stored.previousOpenedAt : null,
    lastOpenedAt: storedOpenedAt,
    lastRoute: normalizeRoute(stored.lastRoute),
    entryRoute: normalizeRoute(stored.entryRoute || stored.lastRoute),
    absenceDays,
    absenceTier: getAbsenceTier(absenceDays),
  };
}

/**
 * Reads the previous `lastOpenedAt` (from `localStorage`, falling back to IndexedDB `sync_meta`),
 * computes `absenceDays` and `absenceTier` in `Asia/Kolkata` calendar days BEFORE updating
 * `lastOpenedAt` to `now`, persists the updated record, and returns the arrival snapshot.
 */
export async function readAndRecordPresence(currentPath, now = new Date()) {
  const normalizedPath = normalizeRoute(currentPath);
  const localPrev = readJsonStorage(PRESENCE_STORAGE_KEY);
  let prev = localPrev?.lastOpenedAt ? localPrev : null;

  if (!prev) {
    const metaPrev = await getSyncMeta(PRESENCE_SYNC_META_KEY);
    if (metaPrev && typeof metaPrev === 'object' && !Array.isArray(metaPrev)) {
      prev = metaPrev;
    }
  }

  const previousOpenedAt =
    typeof prev?.lastOpenedAt === 'string' && prev.lastOpenedAt.trim()
      ? prev.lastOpenedAt
      : null;

  const absenceDays = computeAbsenceDays(previousOpenedAt, now);
  const absenceTier = getAbsenceTier(absenceDays);
  const nowDate = now instanceof Date ? now : new Date(now);
  const nowIso = Number.isNaN(nowDate.getTime()) ? new Date().toISOString() : nowDate.toISOString();

  const snapshot = {
    previousOpenedAt,
    lastOpenedAt: nowIso,
    lastRoute: normalizedPath,
    entryRoute: normalizedPath,
    absenceDays,
    absenceTier,
  };

  latestSnapshot = snapshot;
  writeJsonStorage(PRESENCE_STORAGE_KEY, snapshot);
  notifyPresenceUpdated();
  await setSyncMeta(PRESENCE_SYNC_META_KEY, snapshot);
  return { ...snapshot };
}

/**
 * Updates `lastRoute` during in-session navigation without resetting the arrival gap or `entryRoute`.
 */
export async function updatePresenceRoute(currentPath) {
  const normalizedPath = normalizeRoute(currentPath);
  const current = readPresenceSnapshot();
  if (!current.lastOpenedAt || current.lastRoute === normalizedPath) {
    return current;
  }

  const updated = {
    ...current,
    lastRoute: normalizedPath,
  };
  latestSnapshot = updated;
  writeJsonStorage(PRESENCE_STORAGE_KEY, updated);
  await setSyncMeta(PRESENCE_SYNC_META_KEY, updated);
  return { ...updated };
}

function applyVibePrefOverrides(base, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const next = { ...base };

  if (typeof raw.enabled === 'boolean') {
    next.enabled = raw.enabled;
  }
  if (typeof raw.absenceAlertsEnabled === 'boolean') {
    next.absenceAlertsEnabled = raw.absenceAlertsEnabled;
  }
  if (VIBE_PERSONALITIES.includes(raw.personality)) {
    next.personality = raw.personality;
  }
  if (VIBE_FREQUENCIES.includes(raw.frequency)) {
    next.frequency = raw.frequency;
  }
  const qStart = normalizeTimeString(raw.quietStart);
  if (qStart && isValidHHMM(qStart)) {
    next.quietStart = qStart;
  }
  const qEnd = normalizeTimeString(raw.quietEnd);
  if (qEnd && isValidHHMM(qEnd)) {
    next.quietEnd = qEnd;
  }
  if (Array.isArray(raw.customLines)) {
    next.customLines = raw.customLines
      .map((line) => (typeof line === 'string' ? line.trim() : ''))
      .filter(Boolean)
      .slice(0, 30);
  }

  return next;
}

/**
 * Merges `DEFAULT_VIBE_PREFS` with local fallback (`lifeos_vibe_prefs`) and server-saved
 * `user?.preferences?.vibeCompanion`.
 */
export function readVibePrefs(user) {
  const base = {
    ...DEFAULT_VIBE_PREFS,
    customLines: [...DEFAULT_VIBE_PREFS.customLines],
  };
  const localPrefs = readJsonStorage(VIBE_PREFS_STORAGE_KEY);
  const userPrefs = user?.preferences?.vibeCompanion;
  return applyVibePrefOverrides(applyVibePrefOverrides(base, localPrefs), userPrefs);
}
