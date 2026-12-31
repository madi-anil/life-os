import { DEFAULT_VIEW_PREFERENCES, normalizeViewPreferences } from '@life-os/shared';

export const VIEW_PREFS_STORAGE_KEY = 'lifeos_view_prefs';

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

export function getLocalViewPrefs(storage) {
  try {
    const store = resolveStorage(storage);
    if (!store) return normalizeViewPreferences(DEFAULT_VIEW_PREFERENCES);
    const raw = store.getItem(VIEW_PREFS_STORAGE_KEY);
    if (!raw) return normalizeViewPreferences(DEFAULT_VIEW_PREFERENCES);
    const parsed = JSON.parse(raw);
    return normalizeViewPreferences(parsed);
  } catch {
    return normalizeViewPreferences(DEFAULT_VIEW_PREFERENCES);
  }
}

export function saveLocalViewPrefs(prefs, storage) {
  const normalized = normalizeViewPreferences(prefs);
  try {
    const store = resolveStorage(storage);
    if (store) {
      store.setItem(VIEW_PREFS_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage errors (private browsing / quota).
  }
  return normalized;
}

export function clearLocalViewPrefs(storage) {
  try {
    const store = resolveStorage(storage);
    if (store) {
      store.removeItem(VIEW_PREFS_STORAGE_KEY);
      store.removeItem('lifeos_minimal-prior');
    }
  } catch {
    // Ignore storage errors (private browsing).
  }
}

export function applyViewPrefs(prefs) {
  const normalized = normalizeViewPreferences(prefs);
  if (typeof document === 'undefined' || !document.documentElement) {
    return normalized;
  }
  const root = document.documentElement;
  root.dataset.bg = normalized.backgroundStyle;
  root.dataset.surface = normalized.surfaceStyle;
  root.dataset.motion = normalized.motionLevel;
  root.dataset.density = normalized.density;
  return normalized;
}
