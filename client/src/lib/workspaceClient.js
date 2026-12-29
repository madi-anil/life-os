// Pure Google Identity Services (GIS) OAuth client — ZERO Firebase SDK.
// Access token is kept strictly in JS module memory (never localStorage or sessionStorage).

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/forms.body.readonly',
  'https://www.googleapis.com/auth/forms.responses.readonly',
  'https://www.googleapis.com/auth/contacts.readonly',
].join(' ');

let cachedAccessToken = null;
let expiresAtMs = 0;
let tokenClient = null;
let scriptPromise = null;
const listeners = new Set();

function getClientId() {
  try {
    return (import.meta?.env?.VITE_GOOGLE_CLIENT_ID || '').trim();
  } catch {
    return '';
  }
}

export function isGoogleWorkspaceConfigured() {
  return Boolean(getClientId());
}

export function getWorkspaceAuthState() {
  const configured = isGoogleWorkspaceConfigured();
  const expired = Boolean(cachedAccessToken && expiresAtMs > 0 && Date.now() >= expiresAtMs);
  if (expired) {
    cachedAccessToken = null;
    expiresAtMs = 0;
  }
  const connected = Boolean(cachedAccessToken);
  return {
    isCheckingAuth: false, // Never hang on "Checking..."
    configured,
    connected,
    expired,
    needsAuth: !connected,
    accessToken: cachedAccessToken,
    status: !configured ? 'unconfigured' : connected ? 'connected' : expired ? 'expired' : 'disconnected',
  };
}

function notify() {
  const snapshot = getWorkspaceAuthState();
  for (const fn of listeners) {
    fn(snapshot);
  }
}

export function subscribeWorkspaceAuth(listener) {
  listeners.add(listener);
  listener(getWorkspaceAuthState());
  return () => listeners.delete(listener);
}

export function clearWorkspaceSession() {
  cachedAccessToken = null;
  expiresAtMs = 0;
  notify();
}

function loadGisScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google sign-in is only available in the browser.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Failed to load Google Sign-In script.'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export async function connectGoogleWorkspace() {
  const clientId = getClientId();
  if (!clientId) {
    throw new Error(
      'Set VITE_GOOGLE_CLIENT_ID in .env (Google Cloud OAuth Web Client ID) to enable Google Workspace sync.',
    );
  }
  await loadGisScript();
  if (!window.google?.accounts?.oauth2) {
    throw new Error('Google Identity Services did not initialize.');
  }

  return new Promise((resolve, reject) => {
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: WORKSPACE_SCOPES,
      callback: (resp) => {
        if (resp?.error || !resp?.access_token) {
          reject(new Error(resp?.error_description || resp?.error || 'Google sign-in cancelled.'));
          return;
        }
        cachedAccessToken = resp.access_token;
        const ttlSec = Number(resp.expires_in) || 3500;
        expiresAtMs = Date.now() + Math.max(60, ttlSec - 30) * 1000;
        notify();
        resolve(getWorkspaceAuthState());
      },
      error_callback: (err) => {
        reject(new Error(err?.message || 'Google sign-in popup could not open.'));
      },
    });
    tokenClient.requestAccessToken({ prompt: '' });
  });
}

function requireToken() {
  const st = getWorkspaceAuthState();
  if (!st.accessToken) {
    throw new Error('Connect Google Workspace first.');
  }
  return st.accessToken;
}

async function googleFetch(url, options = {}) {
  const token = requireToken();
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) {
    clearWorkspaceSession();
    throw new Error('Google session expired. Click Reconnect Google to continue.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google API error (${res.status})`);
  }
  return data;
}

export async function listCalendarEvents(maxResults = 10) {
  const nowIso = new Date().toISOString();
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: nowIso,
    maxResults: String(maxResults),
  });
  const data = await googleFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`,
  );
  return Array.isArray(data?.items) ? data.items : [];
}

export async function createCalendarAllDayEvent({ summary, date, description = '' }) {
  const startDate = date || new Date().toISOString().slice(0, 10);
  const nextDay = new Date(`${startDate}T00:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const endDate = nextDay.toISOString().slice(0, 10);
  return googleFetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    body: JSON.stringify({
      summary: String(summary || 'Life-OS Event').slice(0, 200),
      description: String(description || '').slice(0, 1000),
      start: { date: startDate },
      end: { date: endDate },
    }),
  });
}

export async function listGoogleTasks(maxResults = 20) {
  const params = new URLSearchParams({
    showCompleted: 'false',
    maxResults: String(maxResults),
  });
  const data = await googleFetch(`https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?${params}`);
  return Array.isArray(data?.items) ? data.items : [];
}

export async function createGoogleTask({ title, notes = '', due = '' }) {
  const body = {
    title: String(title || 'Life-OS Task').slice(0, 200),
    notes: String(notes || '').slice(0, 1000),
  };
  if (due && /^\d{4}-\d{2}-\d{2}$/.test(due)) {
    body.due = `${due}T00:00:00.000Z`;
  }
  return googleFetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function deleteGoogleTask(taskId) {
  return googleFetch(
    `https://tasks.googleapis.com/tasks/v1/lists/@default/tasks/${encodeURIComponent(taskId)}`,
    { method: 'DELETE' },
  );
}

export async function inspectGoogleForm(formId) {
  const clean = String(formId || '').trim();
  if (!clean) throw new Error('Enter a Google Form ID.');
  const [form, responses] = await Promise.all([
    googleFetch(`https://forms.googleapis.com/v1/forms/${encodeURIComponent(clean)}`),
    googleFetch(`https://forms.googleapis.com/v1/forms/${encodeURIComponent(clean)}/responses`),
  ]);
  return {
    title: form?.info?.title || 'Untitled Form',
    questionCount: Array.isArray(form?.items) ? form.items.length : 0,
    responseCount: Array.isArray(responses?.responses) ? responses.responses.length : 0,
  };
}

export async function listGoogleContacts(pageSize = 25) {
  const params = new URLSearchParams({
    personFields: 'names,emailAddresses,phoneNumbers',
    pageSize: String(pageSize),
  });
  const data = await googleFetch(
    `https://people.googleapis.com/v1/people/me/connections?${params}`,
  );
  return Array.isArray(data?.connections) ? data.connections : [];
}
