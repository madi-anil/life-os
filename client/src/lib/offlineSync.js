import { isRetryableOfflineError } from '@life-os/shared';
import { listOutboxMutations, removeOutboxMutation, setSyncMeta } from './offlineDb.js';

function readNavigatorOnline() {
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    return navigator.onLine;
  }
  return true;
}

let online = readNavigatorOnline();
let pendingCount = 0;
let syncing = false;
let initialized = false;
let activeFlushPromise = null;
let cleanupListeners = null;

const listeners = new Set();

function snapshot() {
  return { online, pendingCount, syncing };
}

function notify() {
  const state = snapshot();
  for (const listener of listeners) {
    listener(state);
  }
}

function isCurrentlyOnline() {
  if (!online) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    online = false;
    return false;
  }
  return true;
}

export function getOfflineStatus() {
  return snapshot();
}

/**
 * Subscribes to online/offline status, syncing state, and pending outbox count updates.
 * Immediately invokes `cb` with the current snapshot.
 */
export function subscribeOfflineStatus(cb) {
  if (typeof cb !== 'function') return () => {};
  listeners.add(cb);
  cb(snapshot());
  return () => {
    listeners.delete(cb);
  };
}

/**
 * Recomputes pending outbox count from IndexedDB and notifies subscribers if changed.
 */
export async function refreshOutboxCount() {
  const items = await listOutboxMutations();
  if (items.length !== pendingCount) {
    pendingCount = items.length;
    notify();
  }
  return pendingCount;
}

/**
 * Replays queued outbox mutations in FIFO order with `Idempotency-Key: clientMutationId`.
 * Stops gracefully on offline/network errors or retryable statuses (408/425/429/5xx).
 * Removes succeeded (2xx) and non-retryable 4xx mutations.
 */
export async function flushOutbox(fetchFn) {
  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  const impl =
    typeof fetchFn === 'function'
      ? fetchFn
      : typeof globalThis !== 'undefined' && typeof globalThis.fetch === 'function'
        ? globalThis.fetch.bind(globalThis)
        : null;

  if (!impl) {
    return {
      flushed: 0,
      dropped: 0,
      remaining: pendingCount,
      stoppedReason: 'no_fetch',
    };
  }

  if (!isCurrentlyOnline()) {
    await refreshOutboxCount();
    return {
      flushed: 0,
      dropped: 0,
      remaining: pendingCount,
      stoppedReason: 'offline',
    };
  }

  activeFlushPromise = (async () => {
    const items = await listOutboxMutations();
    pendingCount = items.length;

    if (items.length === 0) {
      if (syncing) {
        syncing = false;
      }
      notify();
      return { flushed: 0, dropped: 0, remaining: 0, stoppedReason: null };
    }

    syncing = true;
    notify();

    let flushed = 0;
    let dropped = 0;
    let stoppedReason = null;

    try {
      for (const item of items) {
        if (!isCurrentlyOnline()) {
          stoppedReason = 'offline';
          break;
        }

        const hasBody = item.body !== null && item.body !== undefined;
        const headers = {
          'Idempotency-Key': item.clientMutationId,
          ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        };

        let response;
        try {
          response = await impl(item.path, {
            method: item.method,
            credentials: 'include',
            headers,
            body: hasBody ? JSON.stringify(item.body) : undefined,
          });
        } catch (err) {
          const errStatus =
            err && typeof err === 'object' && 'status' in err ? err.status : 0;
          if (!isRetryableOfflineError(errStatus)) {
            await removeOutboxMutation(item.clientMutationId);
            dropped += 1;
            continue;
          }
          stoppedReason = isCurrentlyOnline() ? 'network_error' : 'offline';
          break;
        }

        const status = Number(response?.status);
        const succeeded = Boolean(response?.ok) || (status >= 200 && status < 300);

        if (succeeded) {
          await removeOutboxMutation(item.clientMutationId);
          flushed += 1;
          continue;
        }

        if (isRetryableOfflineError(status)) {
          stoppedReason = 'retryable_error';
          break;
        }

        await removeOutboxMutation(item.clientMutationId);
        dropped += 1;
      }

      if (flushed > 0) {
        await setSyncMeta('lastSyncedAt', new Date().toISOString());
      }
    } finally {
      const remainingItems = await listOutboxMutations();
      pendingCount = remainingItems.length;
      syncing = false;
      activeFlushPromise = null;
      notify();
    }

    return {
      flushed,
      dropped,
      remaining: pendingCount,
      stoppedReason,
    };
  })();

  return activeFlushPromise;
}

/**
 * Attaches window `online` and `offline` listeners once and refreshes the pending count.
 * Returns a cleanup function.
 */
export function initOfflineSync(fetchFn) {
  if (typeof window === 'undefined') {
    return () => {};
  }
  if (initialized && cleanupListeners) {
    return cleanupListeners;
  }

  online = readNavigatorOnline();
  notify();
  void refreshOutboxCount();

  const handleOnline = () => {
    online = true;
    notify();
    void flushOutbox(fetchFn);
  };

  const handleOffline = () => {
    online = false;
    notify();
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  initialized = true;

  cleanupListeners = () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    initialized = false;
    cleanupListeners = null;
  };

  return cleanupListeners;
}
