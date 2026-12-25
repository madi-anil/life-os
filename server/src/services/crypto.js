import crypto from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

function applyPepper(secret, pepper) {
  return crypto.createHmac('sha256', pepper).update(String(secret)).digest('hex');
}

export async function hashSecret(secret, pepper) {
  return argon2.hash(applyPepper(secret, pepper), ARGON2_OPTIONS);
}

export async function verifySecret(hash, secret, pepper) {
  try {
    return await argon2.verify(hash, applyPepper(secret, pepper));
  } catch {
    return false;
  }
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
