/**
 * Shared AES-256-GCM encryption helpers (Node crypto / Web Crypto via globalThis.crypto.subtle)
 * and strict private-section envelope helpers so Diary, Money, Icks, and Selfies
 * are never stored in plaintext outside the authenticated user's own session.
 */

export const PRIVATE_STATE_FIELDS = Object.freeze([
  'diary',
  'diaryDraft',
  'expenses',
  'budgets',
  'bills',
  'icks',
  'briefSelfies',
]);

export function isEncryptedEnvelope(value) {
  if (!value || typeof value !== 'object') return false;
  return (
    value.v === 1 &&
    value.alg === 'AES-256-GCM' &&
    typeof value.iv === 'string' &&
    typeof value.data === 'string'
  );
}

function bytesToBase64(bytes) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64) {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/**
 * Derives a deterministic 256-bit AES key from a secret + per-user salt using PBKDF2-SHA256.
 * Works identically in modern browsers and Node.js (>= 18) via globalThis.crypto.subtle.
 */
async function deriveAesKey(passphrase, saltText) {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: enc.encode(`lifeos-vault-v1:${saltText}`),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptJsonWithPassphrase(payload, passphrase, saltText) {
  const key = await deriveAesKey(passphrase, saltText);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return {
    v: 1,
    alg: 'AES-256-GCM',
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptJsonWithPassphrase(envelope, passphrase, saltText) {
  if (!isEncryptedEnvelope(envelope)) {
    throw new Error('Invalid encrypted envelope format.');
  }
  const key = await deriveAesKey(passphrase, saltText);
  const iv = base64ToBytes(envelope.iv);
  const raw = base64ToBytes(envelope.data);
  const ivBuf = new Uint8Array(iv.length);
  ivBuf.set(iv);
  const dataBuf = new Uint8Array(raw.length);
  dataBuf.set(raw);
  const plainBuf = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBuf },
    key,
    dataBuf,
  );
  const text = new TextDecoder().decode(plainBuf);
  return JSON.parse(text);
}

/**
 * Masks private sections when exporting public/moderator summaries.
 */
export function stripPrivateFieldsForModerator(obj) {
  if (!obj || typeof obj !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (PRIVATE_STATE_FIELDS.includes(k)) continue;
    out[k] = v;
  }
  return out;
}
