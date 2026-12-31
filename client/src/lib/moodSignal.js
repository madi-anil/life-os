const MOOD_EVENT = 'life-os-mood-change';
let currentMood = null;

export function getCurrentMood() {
  return currentMood;
}

export function emitMood(mood) {
  const normalized = typeof mood === 'string' && mood.trim() ? mood.trim() : null;
  if (typeof document !== 'undefined') {
    const nextAttr = normalized || 'neutral';
    if (normalized === currentMood && document.documentElement.dataset.mood === nextAttr) {
      return;
    }
    document.documentElement.dataset.mood = nextAttr;
  } else if (normalized === currentMood) {
    return;
  }

  currentMood = normalized;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MOOD_EVENT, { detail: { mood: normalized } }));
  }
}

export function subscribeMood(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = (event) => callback(event?.detail?.mood ?? null);
  window.addEventListener(MOOD_EVENT, handler);
  return () => window.removeEventListener(MOOD_EVENT, handler);
}
