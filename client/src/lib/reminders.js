import { DEFAULT_REMINDER_PREFS, normalizeReminderPrefs, todayInTz } from '@life-os/shared';

export const REMINDER_PREFS_KEY = 'life-os-reminder-prefs';
export const REMINDER_FIRED_KEY = 'life-os-reminder-fired';
export const REMINDER_PREFS_EVENT = 'life-os-reminder-prefs-change';

export function getReminderPrefs() {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_REMINDER_PREFS };
  }
  try {
    const raw = localStorage.getItem(REMINDER_PREFS_KEY);
    if (!raw) return { ...DEFAULT_REMINDER_PREFS };
    return normalizeReminderPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_REMINDER_PREFS };
  }
}

export function saveReminderPrefs(nextPrefs) {
  const normalized = normalizeReminderPrefs(nextPrefs);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(REMINDER_PREFS_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new Event(REMINDER_PREFS_EVENT));
    } catch {
      // Ignore storage errors (private browsing).
    }
  }
  return normalized;
}

export function getFiredReminderKeys(todayStr = todayInTz(new Date(), 'Asia/Kolkata')) {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(REMINDER_FIRED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.date !== todayStr || !Array.isArray(parsed.keys)) {
      return new Set();
    }
    return new Set(parsed.keys.filter((k) => typeof k === 'string'));
  } catch {
    return new Set();
  }
}

export function markReminderKeysFired(keys, todayStr = todayInTz(new Date(), 'Asia/Kolkata')) {
  if (typeof window === 'undefined' || !Array.isArray(keys) || keys.length === 0) return;
  try {
    const existing = getFiredReminderKeys(todayStr);
    for (const k of keys) existing.add(k);
    const trimmed = Array.from(existing).slice(-200);
    localStorage.setItem(REMINDER_FIRED_KEY, JSON.stringify({ date: todayStr, keys: trimmed }));
  } catch {
    // Ignore storage errors (private browsing).
  }
}

let sharedAudioCtx = null;

/**
 * Plays a gentle two-note alarm chime using native Web Audio API (no external assets).
 * Gracefully returns false when audio is unsupported or blocked prior to user gesture.
 */
export async function playAlarmChime() {
  if (typeof window === 'undefined') return false;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      await sharedAudioCtx.resume();
    }

    const now = sharedAudioCtx.currentTime;
    const notes = [
      { freq: 783.99, delay: 0, dur: 0.24 }, // G5
      { freq: 987.77, delay: 0.16, dur: 0.34 }, // B5
    ];

    for (const note of notes) {
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.delay);

      gain.gain.setValueAtTime(0.0001, now + note.delay);
      gain.gain.exponentialRampToValueAtTime(0.14, now + note.delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.delay + note.dur);

      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(now + note.delay);
      osc.stop(now + note.delay + note.dur + 0.02);
    }
    return true;
  } catch {
    return false;
  }
}

export function getNotificationPermissionState() {
  if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission() {
  if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
    return 'unsupported';
  }
  if (window.Notification.permission === 'granted' || window.Notification.permission === 'denied') {
    return window.Notification.permission;
  }
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission || 'default';
  }
}

export function showBrowserNotification({ title, body, tag, onOpen }) {
  if (
    typeof window === 'undefined' ||
    typeof window.Notification === 'undefined' ||
    window.Notification.permission !== 'granted'
  ) {
    return null;
  }

  try {
    const note = new window.Notification(title, {
      body,
      tag,
      icon: '/icons/icon-192.png',
    });
    note.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus restrictions
      }
      if (typeof onOpen === 'function') {
        onOpen();
      }
      note.close();
    };
    return note;
  } catch {
    return null;
  }
}
