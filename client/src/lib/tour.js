export const CURRENT_TOUR_VERSION = '1.0';
export const SEEN_TOUR_VERSION_KEY = 'life-os-seen-tour-version';
export const REPLAY_TOUR_EVENT = 'life-os-replay-tour';

export const TOUR_STEPS = Object.freeze([
  Object.freeze({
    id: 'sky-today',
    versionAdded: '1.0',
    title: 'Your daily command center',
    description:
      'Track Today’s sky and mountain progress, plan time blocks around your energy, or jump straight to Vision Board and Tasks from any card header.',
    targetSelector: '[data-tour-step="sky-hero"]',
  }),
  Object.freeze({
    id: 'tasks-board',
    versionAdded: '1.0',
    title: 'Timeline & 3-card focus board',
    description:
      'Tap Timeline or Doing now headers to open your full Tasks timeline or Kanban board without opening the menu.',
    targetSelector: '[data-tour-step="today-work"]',
  }),
  Object.freeze({
    id: 'habits-icks',
    versionAdded: '1.0',
    title: 'Gentle habits, Focus & Ick List',
    description:
      'Build anti-fragile habits with 1 weekly freeze, log water/mood/focus timers, and track money or minutes saved on your Ick List.',
    targetSelector: '[data-tour-step="today-habits"]',
  }),
  Object.freeze({
    id: 'money-snapshot',
    versionAdded: '1.0',
    title: 'Monthly spending & Safe to Spend',
    description:
      'Watch category totals in SQL-exact ₹ and tap Open on the Spending card anytime for budgets, buckets, and upcoming bills.',
    targetSelector: '[data-tour-step="today-spending"]',
  }),
  Object.freeze({
    id: 'nav-settings',
    versionAdded: '1.0',
    title: 'Collapsible menu & device controls',
    description:
      'Collapse the sidebar to a compact icon rail on desktop, customize theme, seasons, or reminders, and replay this tour anytime in Settings.',
    targetSelector: '[data-tour-step="main-nav"]',
  }),
]);

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  return window.localStorage || null;
}

export function getSeenTourVersion(storage) {
  try {
    const store = resolveStorage(storage);
    if (!store) return null;
    const raw = store.getItem(SEEN_TOUR_VERSION_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function setSeenTourVersion(version = CURRENT_TOUR_VERSION, storage) {
  const safeVersion = String(version || CURRENT_TOUR_VERSION);
  try {
    const store = resolveStorage(storage);
    if (store) {
      store.setItem(SEEN_TOUR_VERSION_KEY, safeVersion);
    }
  } catch {
    // Ignore storage errors (private browsing).
  }
  return safeVersion;
}

export function compareTourVersions(a, b) {
  const parse = (v) =>
    String(v || '0')
      .split('.')
      .map((part) => Number.parseInt(part, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

export function resolveTourPlan(
  seenVersion,
  currentVersion = CURRENT_TOUR_VERSION,
  steps = TOUR_STEPS,
) {
  if (!seenVersion) {
    return {
      shouldShow: steps.length > 0,
      mode: steps.length > 0 ? 'onboarding' : 'none',
      steps,
    };
  }

  if (compareTourVersions(seenVersion, currentVersion) >= 0) {
    return { shouldShow: false, mode: 'none', steps: [] };
  }

  const deltaSteps = steps.filter(
    (step) =>
      compareTourVersions(step.versionAdded, seenVersion) > 0 &&
      compareTourVersions(step.versionAdded, currentVersion) <= 0,
  );
  if (deltaSteps.length === 0) {
    return { shouldShow: false, mode: 'none', steps: [] };
  }

  return {
    shouldShow: true,
    mode: 'whats_new',
    steps: deltaSteps,
  };
}

export function dispatchReplayTour() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(REPLAY_TOUR_EVENT));
  }
}
