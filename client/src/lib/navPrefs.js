export const NAV_COLLAPSED_KEY = 'life-os-nav-collapsed';

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  return window.localStorage || null;
}

export function getNavCollapsed(storage) {
  try {
    const store = resolveStorage(storage);
    if (!store) return false;
    return store.getItem(NAV_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setNavCollapsed(collapsed, storage) {
  const next = Boolean(collapsed);
  try {
    const store = resolveStorage(storage);
    if (store) {
      store.setItem(NAV_COLLAPSED_KEY, next ? 'true' : 'false');
    }
  } catch {
    // Ignore storage errors (private browsing).
  }
  return next;
}
