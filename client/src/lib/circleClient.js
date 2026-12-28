import {
  decryptJsonWithPassphrase,
  encryptJsonWithPassphrase,
  isEncryptedEnvelope,
} from '@life-os/shared';

// Strictly in-memory session secrets (NEVER stored in localStorage or sessionStorage)
let memberToken = null;
let memberUser = null;
let memberPinInMemory = null;
let moderatorToken = null;
let syncTimer = null;

export function getActiveCircleUser() {
  return memberUser;
}

export function isModeratorAuthenticated() {
  return Boolean(moderatorToken);
}

export function clearModeratorSession() {
  moderatorToken = null;
}

export async function fetchCircleStatus() {
  const res = await fetch('/api/circle/status');
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not load circle status.');
  return data;
}

function extractPrivateSlice(state) {
  return {
    diary: state.diary,
    diaryDraft: state.diaryDraft,
    expenses: state.expenses,
    budgets: state.budgets,
    bills: state.bills,
    icks: state.icks,
    briefSelfies: state.morningBrief?.selfies || [],
  };
}

function buildPublicSlice(state) {
  return {
    version: state.version,
    prefs: state.prefs,
    tasks: state.tasks,
    habits: state.habits,
    goals: state.goals,
    moods: state.moods,
    visionCards: state.visionCards,
    focusSessions: state.focusSessions,
    healthLogs: state.healthLogs,
    auditLogs: state.auditLogs,
    morningBrief: state.morningBrief
      ? {
          ...state.morningBrief,
          selfies: [], // Keep selfies strictly inside AES-256-GCM encrypted envelope!
        }
      : undefined,
    calendarMonth: state.calendarMonth,
    selectedDate: state.selectedDate,
    customAlarms: state.customAlarms || [],
    eveningWrapUps: state.eveningWrapUps || [],
    simulateWidgetError: false,
  };
}

async function mergeDecryptedVault(username, pin, publicState, encryptedPrivate) {
  if (!publicState && !encryptedPrivate) return null;
  const merged = { ...(publicState || {}) };
  if (encryptedPrivate && isEncryptedEnvelope(encryptedPrivate)) {
    const priv = await decryptJsonWithPassphrase(encryptedPrivate, pin, username);
    if (Array.isArray(priv.diary)) merged.diary = priv.diary;
    if (priv.diaryDraft !== undefined) merged.diaryDraft = priv.diaryDraft;
    if (Array.isArray(priv.expenses)) merged.expenses = priv.expenses;
    if (Array.isArray(priv.budgets)) merged.budgets = priv.budgets;
    if (Array.isArray(priv.bills)) merged.bills = priv.bills;
    if (Array.isArray(priv.icks)) merged.icks = priv.icks;
    if (
      Array.isArray(priv.briefSelfies) &&
      merged.morningBrief &&
      typeof merged.morningBrief === 'object'
    ) {
      merged.morningBrief = {
        ...merged.morningBrief,
        selfies: priv.briefSelfies,
      };
    }
  }
  return merged;
}

export async function registerFriendAccount(username, displayName, pin) {
  const res = await fetch('/api/circle/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, displayName, pin }),
  });
  const data = await res.json();
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || `Registration failed (${res.status})`);
  }
  memberToken = data.token;
  memberUser = data.user;
  memberPinInMemory = pin.trim();
  return { user: data.user };
}

export async function loginFriendAccount(username, pin) {
  const res = await fetch('/api/circle/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, pin }),
  });
  const data = await res.json();
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || `Sign-in failed (${res.status})`);
  }
  const hydratedState = await mergeDecryptedVault(
    data.user.username,
    pin.trim(),
    data.publicState,
    data.encryptedPrivate,
  );
  memberToken = data.token;
  memberUser = data.user;
  memberPinInMemory = pin.trim();
  return { user: data.user, hydratedState };
}

export async function logoutFriendAccount() {
  if (syncTimer !== null) {
    window.clearTimeout(syncTimer);
    syncTimer = null;
  }
  const tok = memberToken;
  memberToken = null;
  memberUser = null;
  memberPinInMemory = null;
  if (tok) {
    try {
      await fetch('/api/circle/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tok}` },
      });
    } catch {
      // ignore network errors on logout
    }
  }
}

export async function pushEncryptedVaultNow(state) {
  if (!memberToken || !memberUser || !memberPinInMemory) return false;
  const encryptedPrivate = await encryptJsonWithPassphrase(
    extractPrivateSlice(state),
    memberPinInMemory,
    memberUser.username,
  );
  const res = await fetch('/api/vault', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${memberToken}`,
    },
    body: JSON.stringify({
      publicState: buildPublicSlice(state),
      encryptedPrivate,
    }),
  });
  return res.ok;
}

export function scheduleEncryptedVaultSync(state) {
  if (!memberToken || !memberUser || !memberPinInMemory) return;
  if (syncTimer !== null) {
    window.clearTimeout(syncTimer);
  }
  syncTimer = window.setTimeout(() => {
    syncTimer = null;
    void pushEncryptedVaultNow(state);
  }, 450);
}

// ---- Moderator API calls ----
export async function claimModerator(passcode) {
  const res = await fetch('/api/moderator/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await res.json();
  if (!res.ok || !data.token) throw new Error(data.error || 'Could not claim Moderator access.');
  moderatorToken = data.token;
}

export async function signInModerator(passcode) {
  const res = await fetch('/api/moderator/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await res.json();
  if (!res.ok || !data.token) throw new Error(data.error || 'Invalid Moderator passcode.');
  moderatorToken = data.token;
}

export async function fetchModeratorOverview() {
  if (!moderatorToken) throw new Error('Sign in as Moderator first.');
  const res = await fetch('/api/moderator/overview', {
    headers: { Authorization: `Bearer ${moderatorToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load Moderator overview.');
  return data;
}

export async function saveModeratorConfig(patch) {
  if (!moderatorToken) throw new Error('Sign in as Moderator first.');
  const res = await fetch('/api/moderator/config', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${moderatorToken}`,
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok || !data.config) throw new Error(data.error || 'Could not update circle config.');
  return data.config;
}

export async function toggleMemberLock(username, locked) {
  if (!moderatorToken) throw new Error('Sign in as Moderator first.');
  const res = await fetch(`/api/moderator/members/${encodeURIComponent(username)}/lock`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${moderatorToken}`,
    },
    body: JSON.stringify({ locked }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not update member lock state.');
}

export async function resetMemberAccount(username) {
  if (!moderatorToken) throw new Error('Sign in as Moderator first.');
  const res = await fetch(`/api/moderator/members/${encodeURIComponent(username)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${moderatorToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not reset member account.');
}

export async function changeFriendPin(currentPin, newPin, state) {
  if (!memberToken || !memberUser) throw new Error('Sign in with your friend account first.');
  const nextEncrypted = await encryptJsonWithPassphrase(
    extractPrivateSlice(state),
    newPin.trim(),
    memberUser.username,
  );
  const res = await fetch('/api/circle/change-pin', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${memberToken}`,
    },
    body: JSON.stringify({
      currentPin: currentPin.trim(),
      newPin: newPin.trim(),
      encryptedPrivate: nextEncrypted,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not change PIN.');
  memberPinInMemory = newPin.trim();
}

export async function deleteFriendAccount(pin) {
  if (!memberToken) throw new Error('Sign in with your friend account first.');
  const res = await fetch('/api/circle/delete-account', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${memberToken}`,
    },
    body: JSON.stringify({ pin: pin.trim() }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not delete account.');
  if (syncTimer !== null) {
    window.clearTimeout(syncTimer);
    syncTimer = null;
  }
  memberToken = null;
  memberUser = null;
  memberPinInMemory = null;
}

export async function fetchCircleWeeklyAggregate() {
  if (!memberToken && !moderatorToken) {
    throw new Error('Sign in to load anonymous circle totals.');
  }
  const res = await fetch('/api/circle/weekly-recap', {
    headers: { Authorization: `Bearer ${memberToken || moderatorToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not load circle weekly totals.');
  return data;
}

export async function fetchCircleAuditLogs(limit = 25, offset = 0) {
  if (!moderatorToken) {
    throw new Error('Sign in as Moderator first.');
  }
  const res = await fetch(
    `/api/moderator/circle-audit-logs?limit=${encodeURIComponent(String(limit))}&offset=${encodeURIComponent(String(offset))}`,
    { headers: { Authorization: `Bearer ${moderatorToken}` } },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Audit fetch failed (${res.status})`);
  return { items: data.items || [], total: data.total || 0 };
}
