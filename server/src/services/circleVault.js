import crypto from 'node:crypto';
import {
  CIRCLE_MAX_MEMBERS,
  CIRCLE_MIN_MEMBERS,
  clampCircleCapacity,
  isEncryptedEnvelope,
  isValidPin,
  isValidUsername,
  normalizeUsername,
  stripPrivateFieldsForModerator,
} from '@life-os/shared';
import { withTransaction } from '../db.js';

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000;

const loginFailures = new Map();

function hashPin(pin, salt) {
  return crypto.scryptSync(pin, salt, 64).toString('hex');
}

function verifySecret(secret, salt, expectedHex) {
  if (!salt || !expectedHex) return false;
  const actual = Buffer.from(hashPin(secret, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function verifyEnvPasscode(candidate, expected) {
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

async function issueSession(clientOrPool, actor, role) {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await clientOrPool.query(
    `INSERT INTO circle_sessions (token_hash, actor, role, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [tokenHash, actor, role, expiresAt],
  );
  return token;
}

function checkRateLimit(key) {
  const rec = loginFailures.get(key);
  if (!rec) return { blocked: false };
  if (rec.lockedUntil > Date.now()) {
    const secs = Math.max(1, Math.ceil((rec.lockedUntil - Date.now()) / 1000));
    return { blocked: true, secs };
  }
  if (rec.lockedUntil > 0 && rec.lockedUntil <= Date.now()) {
    loginFailures.delete(key);
  }
  return { blocked: false };
}

function recordFailure(key) {
  const prev = loginFailures.get(key) || { count: 0, lockedUntil: 0 };
  const nextCount = prev.count + 1;
  const lockedUntil = nextCount >= MAX_FAILED_ATTEMPTS ? Date.now() + LOCKOUT_MS : 0;
  loginFailures.set(key, { count: nextCount, lockedUntil });
}

function clearFailures(key) {
  loginFailures.delete(key);
}

export async function addCircleAuditLog(clientOrPool, { actor, role, action, target }) {
  const id = crypto.randomUUID();
  await clientOrPool.query(
    `INSERT INTO circle_audit_logs (id, actor, role, action, target)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, String(actor).slice(0, 48), role, String(action).slice(0, 64), String(target).slice(0, 80)],
  );
  await clientOrPool.query(
    `DELETE FROM circle_audit_logs
     WHERE id NOT IN (
       SELECT id FROM circle_audit_logs ORDER BY created_at DESC LIMIT 500
     )`,
  );
}

export async function getCircleAuditLogs(pool, { limit = 25, offset = 0 } = {}) {
  const safeLimit = Number(limit);
  const safeOffset = Number(offset);
  if (
    !Number.isInteger(safeLimit) ||
    safeLimit < 1 ||
    safeLimit > 100 ||
    !Number.isInteger(safeOffset) ||
    safeOffset < 0
  ) {
    return { ok: false, status: 400, error: 'Invalid limit (1..100) or offset (>=0).' };
  }

  const countRes = await pool.query('SELECT COUNT(*)::int AS total FROM circle_audit_logs');
  const rowsRes = await pool.query(
    `SELECT id, actor, role, action, target, created_at AS "createdAt"
     FROM circle_audit_logs
     ORDER BY created_at DESC
     LIMIT $1 OFFSET $2`,
    [safeLimit, safeOffset],
  );
  return {
    ok: true,
    items: rowsRes.rows,
    total: countRes.rows[0]?.total || 0,
    limit: safeLimit,
    offset: safeOffset,
  };
}

export async function getCircleStatus(pool, config = {}) {
  const settingsRes = await pool.query(
    `SELECT max_members, announcement, moderator_passcode_hash
     FROM circle_settings
     WHERE id = 1`,
  );
  const countRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM circle_members');
  const row = settingsRes.rows[0];
  const envModeratorActive = Boolean(process.env.ADMIN_PASSCODE?.trim() || config.adminPasscode);
  return {
    memberCount: countRes.rows[0]?.cnt || 0,
    maxMembers: clampCircleCapacity(row?.max_members ?? CIRCLE_MIN_MEMBERS),
    minMembers: CIRCLE_MIN_MEMBERS,
    maxAllowed: CIRCLE_MAX_MEMBERS,
    announcement: row?.announcement || '',
    moderatorClaimed: Boolean(row?.moderator_passcode_hash) || envModeratorActive,
    envModeratorActive,
  };
}

export async function registerCircleUser(pool, { username, displayName, pin }) {
  const norm = normalizeUsername(username);
  if (!isValidUsername(norm)) {
    return {
      ok: false,
      status: 400,
      error: 'Username must be 3–24 characters (letters, numbers, ., _, -).',
    };
  }
  const cleanPin = String(pin || '').trim();
  if (!isValidPin(cleanPin)) {
    return { ok: false, status: 400, error: 'PIN passcode must be 4 to 6 digits.' };
  }
  const cleanDisplay = String(displayName || norm).trim().slice(0, 40) || norm;

  return withTransaction(pool, async (client) => {
    const existing = await client.query(
      'SELECT username FROM circle_members WHERE username = $1',
      [norm],
    );
    if (existing.rowCount > 0) {
      return { ok: false, status: 409, error: 'That username is already taken in this circle.' };
    }

    const settingsRes = await client.query(
      'SELECT max_members FROM circle_settings WHERE id = 1 FOR UPDATE',
    );
    const maxMembers = clampCircleCapacity(settingsRes.rows[0]?.max_members ?? CIRCLE_MIN_MEMBERS);
    const countRes = await client.query('SELECT COUNT(*)::int AS cnt FROM circle_members');
    const memberCount = countRes.rows[0]?.cnt || 0;
    if (memberCount >= maxMembers) {
      return {
        ok: false,
        status: 403,
        error: `This friend circle is full (${maxMembers} members max). Ask the Moderator to expand capacity.`,
      };
    }

    const role = memberCount === 0 ? 'owner' : 'member';
    const pinSalt = crypto.randomBytes(16).toString('hex');
    const pinHash = hashPin(cleanPin, pinSalt);

    await client.query(
      `INSERT INTO circle_members (username, display_name, role, pin_salt, pin_hash)
       VALUES ($1, $2, $3, $4, $5)`,
      [norm, cleanDisplay, role, pinSalt, pinHash],
    );
    await client.query(
      `INSERT INTO circle_vaults (username, public_state, encrypted_private)
       VALUES ($1, NULL, NULL)`,
      [norm],
    );

    const token = await issueSession(client, norm, role);
    await addCircleAuditLog(client, {
      actor: norm,
      role,
      action: 'MEMBER_REGISTERED',
      target: norm,
    });

    return {
      ok: true,
      status: 201,
      token,
      user: { username: norm, displayName: cleanDisplay, role },
    };
  });
}

export async function loginCircleUser(pool, { username, pin }) {
  const norm = normalizeUsername(username);
  const cleanPin = String(pin || '').trim();
  const limitKey = `user:${norm}`;
  const rate = checkRateLimit(limitKey);
  if (rate.blocked) {
    return {
      ok: false,
      status: 429,
      error: `Too many failed attempts. Try again in ${rate.secs}s.`,
    };
  }

  const res = await pool.query(
    `SELECT m.username, m.display_name, m.role, m.pin_salt, m.pin_hash, m.locked,
            v.public_state, v.encrypted_private
     FROM circle_members m
     LEFT JOIN circle_vaults v USING (username)
     WHERE m.username = $1`,
    [norm],
  );
  const row = res.rows[0];
  if (!row || !verifySecret(cleanPin, row.pin_salt, row.pin_hash)) {
    recordFailure(limitKey);
    return { ok: false, status: 401, error: 'Invalid username or PIN passcode.' };
  }
  if (row.locked) {
    return {
      ok: false,
      status: 403,
      error: 'This account has been locked by the Moderator.',
    };
  }

  clearFailures(limitKey);
  await pool.query('UPDATE circle_members SET last_active_at = NOW() WHERE username = $1', [norm]);
  const token = await issueSession(pool, row.username, row.role);
  await addCircleAuditLog(pool, {
    actor: row.username,
    role: row.role,
    action: 'MEMBER_SIGNED_IN',
    target: row.username,
  });

  return {
    ok: true,
    status: 200,
    token,
    user: { username: row.username, displayName: row.display_name, role: row.role },
    publicState: row.public_state ?? null,
    encryptedPrivate: row.encrypted_private ?? null,
  };
}

export async function extractBearerSession(pool, authHeader) {
  if (!authHeader || !String(authHeader).startsWith('Bearer ')) return null;
  const rawToken = String(authHeader).slice(7).trim();
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const res = await pool.query(
    `SELECT actor, role, expires_at
     FROM circle_sessions
     WHERE token_hash = $1 AND expires_at > NOW()`,
    [tokenHash],
  );
  const row = res.rows[0];
  if (!row) return null;
  return { username: row.actor, role: row.role, tokenHash };
}

export async function revokeBearerSession(pool, authHeader) {
  if (!authHeader || !String(authHeader).startsWith('Bearer ')) return;
  const rawToken = String(authHeader).slice(7).trim();
  if (!rawToken) return;
  await pool.query('DELETE FROM circle_sessions WHERE token_hash = $1', [hashToken(rawToken)]);
}

export async function getUserVault(pool, username) {
  const res = await pool.query(
    `SELECT m.locked, v.public_state, v.encrypted_private
     FROM circle_members m
     LEFT JOIN circle_vaults v USING (username)
     WHERE m.username = $1`,
    [username],
  );
  if (res.rowCount === 0) {
    return { ok: false, status: 404, error: 'Account not found.' };
  }
  const row = res.rows[0];
  return {
    ok: true,
    status: 200,
    publicState: row.public_state ?? null,
    encryptedPrivate: row.encrypted_private ?? null,
  };
}

export async function saveUserVault(pool, username, { publicState, encryptedPrivate }) {
  const memberRes = await pool.query('SELECT locked FROM circle_members WHERE username = $1', [
    username,
  ]);
  if (memberRes.rowCount === 0) {
    return { ok: false, status: 404, error: 'Account not found.' };
  }
  if (memberRes.rows[0].locked) {
    return { ok: false, status: 403, error: 'Account is locked by the Moderator.' };
  }

  if (encryptedPrivate !== undefined && encryptedPrivate !== null && !isEncryptedEnvelope(encryptedPrivate)) {
    return { ok: false, status: 400, error: 'Invalid AES-256-GCM encrypted envelope.' };
  }

  const safePublic =
    publicState && typeof publicState === 'object' ? stripPrivateFieldsForModerator(publicState) : null;

  await withTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO circle_vaults (username, public_state, encrypted_private, updated_at)
       VALUES ($1, $2::jsonb, $3::jsonb, NOW())
       ON CONFLICT (username) DO UPDATE
       SET public_state = COALESCE($2::jsonb, circle_vaults.public_state),
           encrypted_private = COALESCE($3::jsonb, circle_vaults.encrypted_private),
           updated_at = NOW()`,
      [
        username,
        safePublic ? JSON.stringify(safePublic) : null,
        encryptedPrivate ? JSON.stringify(encryptedPrivate) : null,
      ],
    );
    await client.query('UPDATE circle_members SET last_active_at = NOW() WHERE username = $1', [
      username,
    ]);
  });

  return { ok: true, status: 200 };
}

export async function changeMemberPin(pool, username, currentPin, newPin, encryptedPrivate) {
  const cleanNew = String(newPin || '').trim();
  if (!isValidPin(cleanNew)) {
    return { ok: false, status: 400, error: 'New PIN must be 4 to 6 digits.' };
  }
  if (encryptedPrivate !== undefined && encryptedPrivate !== null && !isEncryptedEnvelope(encryptedPrivate)) {
    return { ok: false, status: 400, error: 'Invalid AES-256-GCM encrypted envelope.' };
  }

  return withTransaction(pool, async (client) => {
    const res = await client.query(
      'SELECT role, pin_salt, pin_hash, locked FROM circle_members WHERE username = $1 FOR UPDATE',
      [username],
    );
    if (res.rowCount === 0) {
      return { ok: false, status: 404, error: 'Account not found.' };
    }
    const row = res.rows[0];
    if (row.locked) {
      return { ok: false, status: 403, error: 'Account is locked by the Moderator.' };
    }
    if (!verifySecret(String(currentPin || '').trim(), row.pin_salt, row.pin_hash)) {
      return { ok: false, status: 401, error: 'Current PIN is incorrect.' };
    }

    const nextSalt = crypto.randomBytes(16).toString('hex');
    const nextHash = hashPin(cleanNew, nextSalt);
    await client.query(
      'UPDATE circle_members SET pin_salt = $2, pin_hash = $3, last_active_at = NOW() WHERE username = $1',
      [username, nextSalt, nextHash],
    );
    if (encryptedPrivate) {
      await client.query(
        'UPDATE circle_vaults SET encrypted_private = $2::jsonb, updated_at = NOW() WHERE username = $1',
        [username, JSON.stringify(encryptedPrivate)],
      );
    }
    await addCircleAuditLog(client, {
      actor: username,
      role: row.role,
      action: 'MEMBER_PIN_CHANGED',
      target: username,
    });
    return { ok: true, status: 200 };
  });
}

export async function deleteMemberAccount(pool, username, pin) {
  return withTransaction(pool, async (client) => {
    const res = await client.query(
      'SELECT role, pin_salt, pin_hash FROM circle_members WHERE username = $1 FOR UPDATE',
      [username],
    );
    if (res.rowCount === 0) {
      return { ok: false, status: 404, error: 'Account not found.' };
    }
    const row = res.rows[0];
    if (!verifySecret(String(pin || '').trim(), row.pin_salt, row.pin_hash)) {
      return { ok: false, status: 401, error: 'PIN verification failed.' };
    }
    await client.query('DELETE FROM circle_sessions WHERE actor = $1', [username]);
    await client.query('DELETE FROM circle_members WHERE username = $1', [username]);
    await addCircleAuditLog(client, {
      actor: username,
      role: row.role,
      action: 'MEMBER_SELF_DELETED',
      target: username,
    });
    return { ok: true, status: 200 };
  });
}

export async function claimModeratorPasscode(pool, passcode) {
  if (process.env.ADMIN_PASSCODE?.trim()) {
    return { ok: false, status: 409, error: 'Moderator passcode is managed by ADMIN_PASSCODE env.' };
  }
  const clean = String(passcode || '').trim();
  if (clean.length < 6) {
    return { ok: false, status: 400, error: 'Moderator passcode must be at least 6 characters.' };
  }

  return withTransaction(pool, async (client) => {
    const res = await client.query(
      'SELECT moderator_passcode_hash FROM circle_settings WHERE id = 1 FOR UPDATE',
    );
    if (res.rows[0]?.moderator_passcode_hash) {
      return { ok: false, status: 409, error: 'Moderator access has already been claimed.' };
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPin(clean, salt);
    await client.query(
      `UPDATE circle_settings
       SET moderator_passcode_salt = $1, moderator_passcode_hash = $2, updated_at = NOW()
       WHERE id = 1`,
      [salt, hash],
    );
    const token = await issueSession(client, 'moderator', 'moderator');
    await addCircleAuditLog(client, {
      actor: 'moderator',
      role: 'moderator',
      action: 'MODERATOR_CLAIMED',
      target: 'circle_settings',
    });
    return { ok: true, status: 201, token };
  });
}

export async function loginModerator(pool, passcode) {
  const rate = checkRateLimit('moderator');
  if (rate.blocked) {
    return {
      ok: false,
      status: 429,
      error: `Too many failed attempts. Try again in ${rate.secs}s.`,
    };
  }

  const clean = String(passcode || '').trim();
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    if (!verifyEnvPasscode(clean, envPass)) {
      recordFailure('moderator');
      return { ok: false, status: 401, error: 'Invalid Moderator passcode.' };
    }
  } else {
    const res = await pool.query(
      'SELECT moderator_passcode_salt, moderator_passcode_hash FROM circle_settings WHERE id = 1',
    );
    const row = res.rows[0];
    if (!row?.moderator_passcode_hash) {
      return { ok: false, status: 400, error: 'Moderator access has not been claimed yet.' };
    }
    if (!verifySecret(clean, row.moderator_passcode_salt, row.moderator_passcode_hash)) {
      recordFailure('moderator');
      return { ok: false, status: 401, error: 'Invalid Moderator passcode.' };
    }
  }

  clearFailures('moderator');
  const token = await issueSession(pool, 'moderator', 'moderator');
  await addCircleAuditLog(pool, {
    actor: 'moderator',
    role: 'moderator',
    action: 'MODERATOR_SIGNED_IN',
    target: 'circle_settings',
  });
  return { ok: true, status: 200, token };
}

export async function getModeratorOverview(pool) {
  const settingsRes = await pool.query(
    'SELECT max_members, announcement, updated_at FROM circle_settings WHERE id = 1',
  );
  const membersRes = await pool.query(
    `SELECT m.username,
            m.display_name AS "displayName",
            m.role,
            m.locked,
            m.created_at AS "createdAt",
            m.last_active_at AS "lastActiveAt",
            jsonb_array_length(COALESCE(v.public_state->'tasks', '[]'::jsonb))::int AS "taskCount",
            (v.encrypted_private IS NOT NULL) AS "privateEncrypted"
     FROM circle_members m
     LEFT JOIN circle_vaults v USING (username)
     ORDER BY m.last_active_at DESC`,
  );
  const row = settingsRes.rows[0];
  return {
    config: {
      maxMembers: clampCircleCapacity(row?.max_members ?? CIRCLE_MIN_MEMBERS),
      announcement: row?.announcement || '',
      updatedAt: row?.updated_at || new Date().toISOString(),
    },
    members: membersRes.rows,
    privacyGuarantee:
      'Diary, Money, Icks, and Selfies are AES-256-GCM encrypted in the browser and never readable by the Moderator.',
  };
}

export async function updateCircleConfig(pool, { maxMembers, announcement }) {
  const nextMax = clampCircleCapacity(maxMembers ?? CIRCLE_MIN_MEMBERS);
  const nextAnnouncement = String(announcement ?? '').trim().slice(0, 280);
  const res = await pool.query(
    `UPDATE circle_settings
     SET max_members = $1, announcement = $2, updated_at = NOW()
     WHERE id = 1
     RETURNING max_members, announcement, updated_at`,
    [nextMax, nextAnnouncement],
  );
  await addCircleAuditLog(pool, {
    actor: 'moderator',
    role: 'moderator',
    action: 'CIRCLE_CONFIG_UPDATED',
    target: `max=${nextMax}`,
  });
  const row = res.rows[0];
  return {
    maxMembers: row.max_members,
    announcement: row.announcement,
    updatedAt: row.updated_at,
  };
}

export async function setMemberLocked(pool, username, locked) {
  const norm = normalizeUsername(username);
  const res = await pool.query(
    'UPDATE circle_members SET locked = $2 WHERE username = $1 RETURNING username',
    [norm, Boolean(locked)],
  );
  if (res.rowCount === 0) {
    return { ok: false, status: 404, error: 'Member not found.' };
  }
  if (locked) {
    await pool.query('DELETE FROM circle_sessions WHERE actor = $1', [norm]);
  }
  await addCircleAuditLog(pool, {
    actor: 'moderator',
    role: 'moderator',
    action: locked ? 'MEMBER_LOCKED' : 'MEMBER_UNLOCKED',
    target: norm,
  });
  return { ok: true, status: 200 };
}

export async function resetMemberByModerator(pool, username) {
  const norm = normalizeUsername(username);
  return withTransaction(pool, async (client) => {
    const existing = await client.query(
      'SELECT username FROM circle_members WHERE username = $1 FOR UPDATE',
      [norm],
    );
    if (existing.rowCount === 0) {
      return { ok: false, status: 404, error: 'Member not found.' };
    }
    await client.query('DELETE FROM circle_sessions WHERE actor = $1', [norm]);
    await client.query('DELETE FROM circle_members WHERE username = $1', [norm]);
    await addCircleAuditLog(client, {
      actor: 'moderator',
      role: 'moderator',
      action: 'MEMBER_RESET_DELETED',
      target: norm,
    });
    return { ok: true, status: 200 };
  });
}

export async function getCircleWeeklyAggregate(pool) {
  const res = await pool.query(
    `SELECT public_state
     FROM circle_vaults
     WHERE (public_state->'prefs'->>'weeklyRecapOptIn')::boolean = TRUE`,
  );

  const cutoff = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  let totalCompletedTasks = 0;
  let totalHabitCompletions = 0;
  let totalFocusMinutes = 0;

  for (const row of res.rows) {
    const st = row.public_state || {};
    if (Array.isArray(st.tasks)) {
      totalCompletedTasks += st.tasks.filter(
        (t) => t?.completed && String(t.dueDate || t.createdAt || '').slice(0, 10) >= cutoff,
      ).length;
    }
    if (Array.isArray(st.habits)) {
      for (const h of st.habits) {
        if (Array.isArray(h?.completedDates)) {
          totalHabitCompletions += h.completedDates.filter((d) => String(d) >= cutoff).length;
        }
      }
    }
    if (Array.isArray(st.focusSessions)) {
      totalFocusMinutes += st.focusSessions
        .filter((s) => String(s?.endedAt || '').slice(0, 10) >= cutoff)
        .reduce((sum, s) => sum + (Number(s?.durationMinutes) || 0), 0);
    }
  }

  return {
    optedInCount: res.rowCount || 0,
    totalCompletedTasks,
    totalHabitCompletions,
    totalFocusMinutes,
    privacyNote: 'Anonymous aggregate totals from members who opted in to Weekly Circle Recap.',
  };
}
