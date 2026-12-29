export const WARDROBE_MEDIA_DB_NAME = 'life_os_wardrobe_media_v1';
export const WARDROBE_MEDIA_STORE = 'photos';
export const MAX_PHOTO_BYTES = 120 * 1024;
export const MAX_PHOTO_DIM = 512;

const DB_VERSION = 1;
const QUALITY_STEPS = [0.82, 0.72, 0.62, 0.52, 0.42, 0.34, 0.26];
const DIM_STEPS = [512, 384, 256, 192];

const objectUrlCache = new Map();
let dbPromise = null;

function buildMediaKey(userId, imageId) {
  return `${String(userId ?? '')}:${String(imageId ?? '')}`;
}

function hasIndexedDb() {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openMediaDb() {
  if (!hasIndexedDb()) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(WARDROBE_MEDIA_DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(WARDROBE_MEDIA_STORE)) {
        db.createObjectStore(WARDROBE_MEDIA_STORE);
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Could not open on-device photo storage'));
    };
  });

  return dbPromise;
}

function runTx(mode, operation) {
  return openMediaDb().then((db) => {
    if (!db) return null;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(WARDROBE_MEDIA_STORE, mode);
      const store = tx.objectStore(WARDROBE_MEDIA_STORE);
      const request = operation(store);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Photo storage operation failed'));
    });
  });
}

function revokeCachedUrl(key) {
  const existing = objectUrlCache.get(key);
  if (existing) {
    URL.revokeObjectURL(existing);
    objectUrlCache.delete(key);
  }
}

export async function saveWardrobePhoto(userId, imageId, blob) {
  if (!userId || !imageId || !(blob instanceof Blob)) {
    throw new Error('Valid user, image ID, and photo blob are required');
  }
  const key = buildMediaKey(userId, imageId);
  await runTx('readwrite', (store) => store.put(blob, key));
  revokeCachedUrl(key);
  return key;
}

export async function getWardrobePhotoUrl(userId, imageId) {
  if (!userId || !imageId) return null;
  const key = buildMediaKey(userId, imageId);
  if (objectUrlCache.has(key)) {
    return objectUrlCache.get(key);
  }
  try {
    const blob = await runTx('readonly', (store) => store.get(key));
    if (!(blob instanceof Blob)) return null;
    const url = URL.createObjectURL(blob);
    objectUrlCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

export async function deleteWardrobePhoto(userId, imageId) {
  if (!userId || !imageId) return;
  const key = buildMediaKey(userId, imageId);
  revokeCachedUrl(key);
  try {
    await runTx('readwrite', (store) => store.delete(key));
  } catch {
    // Ignore deletion errors if storage is unavailable or already cleared.
  }
}

/**
 * Deletes all stored wardrobe photos whose key starts with `${userId}:`.
 * If `userId` is omitted or empty, clears the entire photo store.
 * Gracefully no-ops if IndexedDB is unavailable or fails.
 */
export async function clearUserWardrobePhotos(userId) {
  const prefix = userId !== undefined && userId !== null && String(userId) !== ''
    ? `${String(userId)}:`
    : null;

  for (const key of Array.from(objectUrlCache.keys())) {
    if (!prefix || key.startsWith(prefix)) {
      revokeCachedUrl(key);
    }
  }

  if (!hasIndexedDb()) return false;

  try {
    const db = await openMediaDb();
    if (!db) return false;

    return await new Promise((resolve) => {
      try {
        const tx = db.transaction(WARDROBE_MEDIA_STORE, 'readwrite');
        const store = tx.objectStore(WARDROBE_MEDIA_STORE);

        if (!prefix) {
          store.clear();
        } else {
          const req = store.getAllKeys();
          req.onsuccess = () => {
            const keys = Array.isArray(req.result) ? req.result : [];
            for (const key of keys) {
              if (typeof key === 'string' && key.startsWith(prefix)) {
                store.delete(key);
              }
            }
          };
          req.onerror = () => resolve(false);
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

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Could not read photo data'));
    reader.readAsDataURL(blob);
  });
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function decodeImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall back to HTMLImageElement for formats/browsers where createImageBitmap fails.
    }
  }

  const tempUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that image file'));
      el.src = tempUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(tempUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(tempUrl);
    throw err;
  }
}

/**
 * Offline Canvas 2D square center crop + resize (max 512px) iteratively compressed
 * to WebP/JPEG at <= 120 KB.
 */
export async function processClothingImage(file) {
  if (!file || typeof file.type !== 'string' || !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }

  const decoded = await decodeImageSource(file);
  try {
    const { source, width, height } = decoded;
    if (!width || !height) {
      throw new Error('Image dimensions could not be determined.');
    }

    const cropSide = Math.min(width, height);
    const sx = Math.floor((width - cropSide) / 2);
    const sy = Math.floor((height - cropSide) / 2);

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image processing.');
    }

    const mimeCandidates = ['image/webp', 'image/jpeg'];
    let smallestBlob = null;

    for (const targetDim of DIM_STEPS) {
      const dim = Math.min(MAX_PHOTO_DIM, targetDim, cropSide);
      const outputDim = Math.max(128, dim);
      canvas.width = outputDim;
      canvas.height = outputDim;
      ctx.clearRect(0, 0, outputDim, outputDim);
      ctx.drawImage(source, sx, sy, cropSide, cropSide, 0, 0, outputDim, outputDim);

      for (const mimeType of mimeCandidates) {
        for (const quality of QUALITY_STEPS) {
          const blob = await canvasToBlob(canvas, mimeType, quality);
          if (!blob) continue;
          if (!smallestBlob || blob.size < smallestBlob.size) {
            smallestBlob = blob;
          }
          if (
            blob.size <= MAX_PHOTO_BYTES &&
            (blob.type === 'image/webp' || blob.type === 'image/jpeg')
          ) {
            return blob;
          }
          if (blob.type !== mimeType && mimeType === 'image/webp') {
            // Browser does not support WebP encoding; move directly to JPEG.
            break;
          }
        }
      }
    }

    if (!smallestBlob) {
      throw new Error('Could not compress this image.');
    }

    return smallestBlob;
  } finally {
    decoded.cleanup();
  }
}
