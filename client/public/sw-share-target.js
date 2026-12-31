const SHARE_DB_NAME = 'life_os_share_target_v1';
const SHARE_STORE_NAME = 'shares';
const SHARE_DB_VERSION = 1;

function openShareDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const req = indexedDB.open(SHARE_DB_NAME, SHARE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
        db.createObjectStore(SHARE_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

async function storeIncomingShare(record) {
  const db = await openShareDb();
  if (!db) return;
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SHARE_STORE_NAME, 'readwrite');
      tx.objectStore(SHARE_STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Share write failed'));
      tx.onabort = () => reject(tx.error || new Error('Share write aborted'));
    });
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors.
    }
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!request || request.method !== 'POST') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin || url.pathname !== '/money') {
    return;
  }

  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  const isShareTarget =
    url.searchParams.get('share') === '1' || contentType.includes('multipart/form-data');

  if (!isShareTarget) return;

  event.respondWith(
    (async () => {
      try {
        const formData = await request.formData();
        const title = String(formData.get('title') || '').trim();
        const text = String(formData.get('text') || '').trim();
        const sharedUrl = String(formData.get('url') || '').trim();
        const mediaEntries = formData.getAll('media');
        const media = mediaEntries.find((entry) => entry instanceof Blob && entry.size > 0) || null;

        let fileBlob = null;
        let fileName = '';
        let fileType = '';
        if (media) {
          fileType = media.type || 'image/png';
          fileName = media instanceof File && media.name ? media.name : 'shared-receipt.png';
          const buffer = await media.arrayBuffer();
          fileBlob = new Blob([buffer], { type: fileType });
        }

        await storeIncomingShare({
          id: 'latest',
          title,
          text,
          url: sharedUrl,
          fileBlob,
          fileName,
          fileType,
          createdAt: Date.now(),
        });
      } catch {
        // Redirect cleanly so the Money screen still opens even if storage throws.
      }

      return Response.redirect('/money?share=1', 303);
    })(),
  );
});
