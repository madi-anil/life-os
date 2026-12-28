/**
 * Pure validation helpers for the private 10–20 friend circle accounts & Moderator rules.
 */

export const CIRCLE_MIN_MEMBERS = 10;
export const CIRCLE_MAX_MEMBERS = 20;

export function clampCircleCapacity(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return CIRCLE_MIN_MEMBERS;
  return Math.max(CIRCLE_MIN_MEMBERS, Math.min(CIRCLE_MAX_MEMBERS, Math.round(num)));
}

export function normalizeUsername(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase();
}

export function isValidUsername(raw) {
  return /^[a-z0-9][a-z0-9._-]{2,23}$/.test(normalizeUsername(raw));
}

export function isValidPin(raw) {
  return /^\d{4,6}$/.test(String(raw || '').trim());
}

export function canRegisterNewMember(currentCount, maxMembers) {
  const cap = clampCircleCapacity(maxMembers);
  return currentCount < cap;
}

export function getUserStorageKey(username) {
  const clean = normalizeUsername(username || '');
  if (!clean || clean === 'local') return 'life_os_xr_state_v2';
  return `life_os_xr_user_${clean}_v2`;
}
