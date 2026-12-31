export const SHARE_TARGET_DB_NAME = 'life_os_share_target_v1';
export const SHARE_TARGET_STORE = 'shares';
export const SHARE_TARGET_DB_VERSION = 1;
const LATEST_SHARE_KEY = 'latest';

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

function openShareTargetDb() {
  const idb = getIndexedDb();
  if (!idb || typeof idb.open !== 'function') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    let request;
    try {
      request = idb.open(SHARE_TARGET_DB_NAME, SHARE_TARGET_DB_VERSION);
    } catch {
      resetDbPromise();
      resolve(null);
      return;
    }

    request.onupgradeneeded = () => {
      try {
        const db = request.result;
        if (!db.objectStoreNames.contains(SHARE_TARGET_STORE)) {
          db.createObjectStore(SHARE_TARGET_STORE, { keyPath: 'id' });
        }
      } catch {
        // Handled by transaction/onerror below.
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

/**
 * Stores a pending share payload (used by tests or fallback handoffs).
 */
export async function savePendingShare({
  title = '',
  text = '',
  url = '',
  fileBlob = null,
  fileName = '',
  fileType = '',
} = {}) {
  const db = await openShareTargetDb();
  if (!db) return false;

  const record = {
    id: LATEST_SHARE_KEY,
    title: String(title || ''),
    text: String(text || ''),
    url: String(url || ''),
    fileBlob: fileBlob instanceof Blob ? fileBlob : null,
    fileName: String(fileName || (fileBlob instanceof File ? fileBlob.name : '') || ''),
    fileType: String(fileType || (fileBlob instanceof Blob ? fileBlob.type : '') || ''),
    createdAt: Date.now(),
  };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SHARE_TARGET_STORE, 'readwrite');
      tx.objectStore(SHARE_TARGET_STORE).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/**
 * Atomically reads the newest pending PWA share item and immediately deletes it
 * so no screenshot blob or text lingers in IndexedDB after consumption.
 */
export async function consumePendingShare() {
  const db = await openShareTargetDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SHARE_TARGET_STORE, 'readwrite');
      const store = tx.objectStore(SHARE_TARGET_STORE);
      const getAllReq = store.getAll();
      let consumed = null;

      getAllReq.onsuccess = () => {
        const rows = Array.isArray(getAllReq.result) ? getAllReq.result : [];
        if (rows.length === 0) return;

        rows.sort((a, b) => Number(b?.createdAt || 0) - Number(a?.createdAt || 0));
        const newest = rows[0];
        if (newest) {
          const blob = newest.fileBlob || newest.file || null;
          consumed = {
            id: newest.id,
            title: String(newest.title || ''),
            text: String(newest.text || ''),
            url: String(newest.url || ''),
            file: blob instanceof Blob ? blob : null,
            fileName: String(newest.fileName || ''),
            fileType: String(newest.fileType || (blob instanceof Blob ? blob.type : '') || ''),
            createdAt: newest.createdAt || null,
          };
        }
        // Delete immediately inside the same readwrite transaction.
        store.clear();
      };

      getAllReq.onerror = () => {
        consumed = null;
      };
      tx.oncomplete = () => resolve(consumed);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Wipes the entire share-target IndexedDB store (invoked on logout).
 */
export async function clearShareTargetBlobs() {
  const db = await openShareTargetDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      if (!db.objectStoreNames.contains(SHARE_TARGET_STORE)) {
        resolve(true);
        return;
      }
      const tx = db.transaction(SHARE_TARGET_STORE, 'readwrite');
      tx.objectStore(SHARE_TARGET_STORE).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}
