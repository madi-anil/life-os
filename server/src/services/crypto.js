import crypto from 'node:crypto';
import { Algorithm, hash as argon2Hash, verify as argon2Verify } from '@node-rs/argon2';
import jwt from 'jsonwebtoken';

const ARGON2_OPTIONS = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

function applyPepper(secret, pepper) {
  return crypto.createHmac('sha256', pepper).update(String(secret)).digest('hex');
}

export async function hashSecret(secret, pepper) {
  return argon2Hash(applyPepper(secret, pepper), ARGON2_OPTIONS);
}

export async function verifySecret(hash, secret, pepper) {
  try {
    return await argon2Verify(hash, applyPepper(secret, pepper));
  } catch {
    return false;
  }
}

let dummyHashPromise;
export async function burnDummySecretVerify(secret, pepper) {
  if (!dummyHashPromise) {
    dummyHashPromise = hashSecret('timing-padding-secret', 'timing-padding-pepper');
  }
  const dummyHash = await dummyHashPromise;
  await verifySecret(dummyHash, secret, pepper);
}

export function signSessionToken(user, config) {
  return jwt.sign(
    {
      sub: user.id,
      sv: user.session_version,
      role: user.role,
    },
    config.jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn: '7d',
    },
  );
}

export function verifySessionToken(token, config) {
  return jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
}

export function setSessionCookie(res, token, config) {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    path: '/',
    maxAge: config.cookieMaxAgeMs,
  });
}

export function clearSessionCookie(res, config) {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    path: '/',
  });
}

export async function verifyTurnstileToken(token, remoteIp, config) {
  if (!config.turnstileSecretKey) {
    return false;
  }

  const form = new URLSearchParams();
  form.set('secret', config.turnstileSecretKey);
  form.set('response', token);
  if (remoteIp) form.set('remoteip', remoteIp);

  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal: AbortSignal.timeout(config.externalTimeoutMs),
  });

  if (!response.ok) {
    return false;
  }

  const data = await response.json();
  return data?.success === true;
}

/**
 * Generates a Cloudinary SHA-1 upload signature per official docs:
 * sort params alphabetically, join key=value with &, append API secret directly, SHA-1 hex.
 */
export function signCloudinaryParams(params, apiSecret) {
  const serialized = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== '')
    .sort((a, b) => a.localeCompare(b))
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${serialized}${apiSecret}`).digest('hex');
}

/**
 * Fetches real uploaded asset metadata (bytes, format) from Cloudinary Admin API.
 * Uses HTTP Basic auth (API key : API secret) with a 5-second timeout.
 */
export async function getCloudinaryImageResource(publicId, config) {
  const encodedId = publicId
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  const auth = Buffer.from(`${config.cloudinaryApiKey}:${config.cloudinaryApiSecret}`).toString(
    'base64',
  );
  const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudinaryCloudName)}/resources/image/upload/${encodedId}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Basic ${auth}` },
    signal: AbortSignal.timeout(config.externalTimeoutMs),
  });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`Cloudinary metadata check failed (${res.status})`);
  }
  return res.json();
}

/**
 * Deletes an image asset from Cloudinary via the signed Upload API destroy endpoint.
 */
export async function destroyCloudinaryImage(publicId, config) {
  const timestamp = Math.round(Date.now() / 1000);
  const paramsToSign = {
    invalidate: 'true',
    public_id: publicId,
    timestamp,
  };
  const signature = signCloudinaryParams(paramsToSign, config.cloudinaryApiSecret);
  const form = new URLSearchParams();
  form.set('public_id', publicId);
  form.set('invalidate', 'true');
  form.set('timestamp', String(timestamp));
  form.set('api_key', config.cloudinaryApiKey);
  form.set('signature', signature);

  const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudinaryCloudName)}/image/destroy`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal: AbortSignal.timeout(config.externalTimeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Cloudinary destroy failed (${res.status})`);
  }
  return res.json();
}

export function extractCloudinaryPublicId(rawUrl, cloudName) {
  if (typeof rawUrl !== 'string' || !cloudName) return null;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com') {
    return null;
  }
  const prefix = `/${cloudName}/image/upload/`;
  if (!parsed.pathname.startsWith(prefix)) return null;
  const rest = parsed.pathname.slice(prefix.length);
  if (rest.includes('..') || rest.includes('\\')) return null;
  const versionSplit = rest.split(/\/v\d+\//);
  const assetPath =
    versionSplit.length > 1 ? versionSplit[versionSplit.length - 1] : rest.replace(/^v\d+\//, '');
  const publicId = assetPath.replace(/\.[a-zA-Z0-9]+$/, '');
  return publicId || null;
}

const BYOK_ENC_VERSION = 'v1';
const BYOK_SALT = 'life-os-byok-v1';
const BYOK_INFO = 'user-ai-api-key';

function deriveByokKey(config) {
  const rawMaterial = String(
    process.env.AI_KEY_ENCRYPTION_SECRET ||
      config?.aiKeyEncryptionSecret ||
      config?.jwtSecret ||
      config?.passcodePepper ||
      '',
  ).trim();
  if (!rawMaterial) {
    throw new Error('Server encryption secret is not configured');
  }
  return Buffer.from(crypto.hkdfSync('sha256', rawMaterial, BYOK_SALT, BYOK_INFO, 32));
}

export function encryptSecret(plaintext, config) {
  const value = String(plaintext ?? '');
  if (!value) {
    throw new Error('Cannot encrypt an empty secret');
  }
  const key = deriveByokKey(config);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${BYOK_ENC_VERSION}:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(envelope, config) {
  if (typeof envelope !== 'string' || !envelope.trim()) {
    throw new Error('Invalid encrypted secret envelope');
  }
  const parts = envelope.split(':');
  if (parts.length !== 4 || parts[0] !== BYOK_ENC_VERSION) {
    throw new Error('Unsupported encrypted secret format');
  }
  const [, ivB64, tagB64, ctB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(ctB64, 'base64');
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
    throw new Error('Corrupted encrypted secret envelope');
  }
  const key = deriveByokKey(config);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

export function maskKeyLast4(rawKey) {
  const clean = String(rawKey || '').trim();
  if (!clean) return '';
  return clean.slice(-4);
}

