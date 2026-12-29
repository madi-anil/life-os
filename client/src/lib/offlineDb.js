import {
  OFFLINE_DB_NAME,
  OFFLINE_DB_VERSION,
  OFFLINE_STORES,
  buildMutationEnvelope,
} from '@life-os/shared';

const OKF_BUNDLE_KEY = 'current';

let dbPromise = null;

function getIndexedDb() {
  if (typeof globalThis === 'undefined') return null;
  try {
    return globalThis.indexedDB || null;
  } catch {
    return null;
  }
}

function resetDbPromise() {
  dbPromise = null;
}

function ensureObjectStores(db) {
  if (!db.objectStoreNames.contains(OFFLINE_STORES.API_CACHE)) {
    db.createObjectStore(OFFLINE_STORES.API_CACHE, { keyPath: 'key' });
  }
  if (!db.objectStoreNames.contains(OFFLINE_STORES.MUTATION_OUTBOX)) {
    const outbox = db.createObjectStore(OFFLINE_STORES.MUTATION_OUTBOX, {
      keyPath: 'clientMutationId',
    });
    if (!outbox.indexNames.contains('createdAt')) {
      outbox.createIndex('createdAt', 'createdAt', { unique: false });
    }
  }
  if (!db.objectStoreNames.contains(OFFLINE_STORES.SYNC_META)) {
    db.createObjectStore(OFFLINE_STORES.SYNC_META, { keyPath: 'key' });
  }
  if (!db.objectStoreNames.contains(OFFLINE_STORES.OKF_CACHE)) {
    db.createObjectStore(OFFLINE_STORES.OKF_CACHE, { keyPath: 'key' });
  }
}

function openOfflineDb() {
  const idb = getIndexedDb();
  if (!idb || typeof idb.open !== 'function') {
    return Promise.resolve(null);
  }
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve) => {
    let request;
    try {
      request = idb.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
    } catch {
      resetDbPromise();
      resolve(null);
      return;
    }

    request.onupgradeneeded = () => {
      try {
        ensureObjectStores(request.result);
      } catch {
        // Handled by transaction abort/error below.
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // Ignore close errors.
        }
        resetDbPromise();
      };
      db.onclose = resetDbPromise;
      resolve(db);
    };

    request.onerror = () => {
      resetDbPromise();
      resolve(null);
    };

    request.onblocked = () => {
      resetDbPromise();
      resolve(null);
    };
  });

  return dbPromise;
}

async function runRead(storeName, key) {
  const db = await openOfflineDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function runPut(storeName, record) {
  const db = await openOfflineDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function runDelete(storeName, key) {
  const db = await openOfflineDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function compareOutboxFifo(a, b) {
  const timeA = String(a?.createdAt || '');
  const timeB = String(b?.createdAt || '');
  if (timeA < timeB) return -1;
  if (timeA > timeB) return 1;
  const idA = String(a?.clientMutationId || '');
  const idB = String(b?.clientMutationId || '');
  return idA.localeCompare(idB);
}

/**
 * Stores a JSON-serializable API response snapshot under `key`.
 * Gracefully no-ops and returns false if IndexedDB is unavailable.
 */
export async function putApiCache(key, data) {
  if (typeof key !== 'string' || !key) return false;
  return runPut(OFFLINE_STORES.API_CACHE, {
    key,
    data,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Reads a cached API response snapshot for `key`, or null if missing/unavailable.
 */
export async function getApiCache(key) {
  if (typeof key !== 'string' || !key) return null;
  const record = await runRead(OFFLINE_STORES.API_CACHE, key);
  return record ? record.data : null;
}

/**
 * Normalizes and enqueues a mutation envelope in the offline outbox.
 * Returns the persisted record, or null if IndexedDB is unavailable.
 */
export async function enqueueMutation(envelope) {
  const normalized = buildMutationEnvelope(envelope);
  const record = {
    ...normalized,
    attempts:
      Number.isInteger(envelope?.attempts) && envelope.attempts >= 0
        ? envelope.attempts
        : normalized.attempts,
    status:
      typeof envelope?.status === 'string' && envelope.status.trim()
        ? envelope.status.trim()
        : normalized.status,
  };
  const ok = await runPut(OFFLINE_STORES.MUTATION_OUTBOX, record);
  return ok ? record : null;
}

/**
 * Lists all queued offline mutations in FIFO order (oldest createdAt first).
 */
export async function listOutboxMutations() {
  const db = await openOfflineDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(OFFLINE_STORES.MUTATION_OUTBOX, 'readonly');
      const store = tx.objectStore(OFFLINE_STORES.MUTATION_OUTBOX);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        resolve(rows.slice().sort(compareOutboxFifo));
      };
      req.onerror = () => resolve([]);
      tx.onabort = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

/**
 * Removes a mutation from the offline outbox by `clientMutationId`.
 */
export async function removeOutboxMutation(clientMutationId) {
  if (typeof clientMutationId !== 'string' || !clientMutationId) return false;
  return runDelete(OFFLINE_STORES.MUTATION_OUTBOX, clientMutationId);
}

/**
 * Reads a sync metadata value by `key`, or null if missing/unavailable.
 */
export async function getSyncMeta(key) {
  if (typeof key !== 'string' || !key) return null;
  const record = await runRead(OFFLINE_STORES.SYNC_META, key);
  return record ? record.value : null;
}

/**
 * Persists a sync metadata value under `key`.
 */
export async function setSyncMeta(key, value) {
  if (typeof key !== 'string' || !key) return false;
  return runPut(OFFLINE_STORES.SYNC_META, {
    key,
    value,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Stores the current offline knowledge bundle in `okf_cache`.
 */
export async function putOkfBundle(bundle) {
  return runPut(OFFLINE_STORES.OKF_CACHE, {
    key: OKF_BUNDLE_KEY,
    bundle,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Reads the current offline knowledge bundle from `okf_cache`, or null if missing/unavailable.
 */
export async function getOkfBundle() {
  const record = await runRead(OFFLINE_STORES.OKF_CACHE, OKF_BUNDLE_KEY);
  return record ? record.bundle : null;
}

/**
 * Clears user-scoped offline stores (`api_cache`, `mutation_outbox`, `sync_meta`)
 * while preserving the non-PII `okf_cache` for offline Guide lookups.
 * Gracefully no-ops and returns false if IndexedDB is unavailable or fails.
 */
export async function clearUserOfflineData() {
  try {
    const db = await openOfflineDb();
    if (!db) return false;

    const targetStores = [
      OFFLINE_STORES.API_CACHE,
      OFFLINE_STORES.MUTATION_OUTBOX,
      OFFLINE_STORES.SYNC_META,
    ].filter((name) => db.objectStoreNames.contains(name));

    if (targetStores.length === 0) return false;

    return await new Promise((resolve) => {
      try {
        const tx = db.transaction(targetStores, 'readwrite');
        for (const name of targetStores) {
          tx.objectStore(name).clear();
        }
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  } catch {
    return false;
  }
}
