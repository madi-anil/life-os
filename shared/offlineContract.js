export const OFFLINE_DB_NAME = 'life_os_offline_v1';
export const OFFLINE_DB_VERSION = 1;

export const OFFLINE_STORES = Object.freeze({
  API_CACHE: 'api_cache',
  MUTATION_OUTBOX: 'mutation_outbox',
  SYNC_META: 'sync_meta',
  OKF_CACHE: 'okf_cache',
});

export const WARDROBE_MEDIA_DB_NAME = 'life_os_wardrobe_media_v1';

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function fallbackMutationId() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Builds a normalized offline outbox mutation envelope safe to persist in IndexedDB.
 */
export function buildMutationEnvelope({
  clientMutationId,
  method = 'POST',
  path,
  body = null,
  createdAt,
} = {}) {
  const normalizedMethod = String(method || '').trim().toUpperCase();
  if (!MUTATION_METHODS.has(normalizedMethod)) {
    throw new TypeError(`Unsupported offline mutation method: ${method}`);
  }

  const normalizedPath = typeof path === 'string' ? path.trim() : '';
  if (!normalizedPath || !normalizedPath.startsWith('/')) {
    throw new TypeError('Offline mutation path must be a relative path starting with "/"');
  }

  const normalizedId =
    typeof clientMutationId === 'string' && clientMutationId.trim()
      ? clientMutationId.trim()
      : fallbackMutationId();

  const normalizedCreatedAt =
    typeof createdAt === 'string' && createdAt.trim()
      ? createdAt.trim()
      : new Date().toISOString();

  return {
    clientMutationId: normalizedId,
    method: normalizedMethod,
    path: normalizedPath,
    body: body === undefined ? null : body,
    createdAt: normalizedCreatedAt,
    attempts: 0,
    status: 'pending',
  };
}

/**
 * Returns true when an offline replay failure is transient and should stay queued for retry.
 * Network/missing status (0, null, undefined), timeouts (408/425), rate limits (429), and 5xx retry.
 */
export function isRetryableOfflineError(status) {
  if (status === null || status === undefined || status === 0) return true;
  const code = Number(status);
  if (!Number.isFinite(code)) return false;
  if (code === 0) return true;
  if (code === 408 || code === 425 || code === 429) return true;
  return code >= 500 && code <= 599;
}
