export const CURRENT_TOUR_VERSION = '1.0';
export const SEEN_TOUR_VERSION_KEY = 'life-os-seen-tour-version';
export const WELCOME_DISMISSED_KEY = 'life-os-welcome-dismissed';
export const REPLAY_TOUR_EVENT = 'life-os-replay-tour';

export const TOUR_STEPS = Object.freeze([
  Object.freeze({
    id: 'today-command-center',
    versionAdded: '1.0',
    title: 'Today Command Center & Sky Hero',
    description:
      'Start every morning here with your seasonal sky banner and mountain progress climb. Check your scheduled timeline, water intake, mood check-in, focus timer, and spending snapshot in one calm view. Jump straight to any workspace tool from card headers or customize which dashboard cards appear first.',
    quickTip: 'Tap Plan my day in the sky hero to auto-fit open tasks into free hours.',
    route: '/today',
    targetSelector: '[data-tour-step="sky-hero"]',
  }),
  Object.freeze({
    id: 'tasks-time-blocking',
    versionAdded: '1.0',
    title: 'Tasks & Time-Blocking',
    description:
      'Organize upcoming tasks with clear energy tags, estimated durations, and daily time blocks so your schedule matches how you actually feel. When plans shift mid-afternoon, use the Running Late buttons to bump remaining blocks forward smoothly without losing your day or needing to rebuild your list.',
    quickTip: 'Tag tasks as low, medium, or high energy so scheduling fits your natural rhythm.',
    route: '/tasks',
    targetSelector: '[data-tour-step="today-work"]',
  }),
  Object.freeze({
    id: 'focus-board',
    versionAdded: '1.0',
    title: '3-Card Focus Board',
    description:
      'Keep overwhelm out of your day by limiting your active work-in-progress column to just three cards at a time. Move items from To Do into Doing Now when you are ready to commit, finish one before pulling the next, and link tasks directly to 2027 goals.',
    quickTip: 'Your Doing Now cards surface right on Today so priorities stay visible.',
    route: '/board',
    targetSelector: '[data-tour-step="today-work"]',
  }),
  Object.freeze({
    id: 'habits-ick-list',
    versionAdded: '1.0',
    title: 'Anti-Fragile Habits & Ick List',
    description:
      'Build steady routines using gentle strength percentages that never reset to zero after a single missed day, plus one weekly freeze when life gets busy. Pair positive habits with your Ick List to name draining behaviors, create healthier counter-goals, and track money or minutes saved across 2027.',
    quickTip: 'Promote any Ick List counter-goal onto your Board with one tap.',
    route: '/icks',
    targetSelector: '[data-tour-step="today-habits"]',
  }),
  Object.freeze({
    id: 'money-safe-to-spend',
    versionAdded: '1.0',
    title: 'Money & Safe-to-Spend',
    description:
      'Log daily expenses in seconds, organize monthly category budgets, and track recurring bills before they surprise you. Your Safe-to-Spend balance updates automatically across needs, wants, and savings buckets so you always know what remains available this month without maintaining complicated spreadsheets or exposing private financial logs.',
    quickTip: 'Set category limits under Budgets to keep Safe-to-Spend accurate all month.',
    route: '/money',
    targetSelector: '[data-tour-step="today-spending"]',
  }),
  Object.freeze({
    id: 'private-wardrobe',
    versionAdded: '1.0',
    title: 'Private Wardrobe',
    description:
      'Catalog your favorite clothing pieces, tag seasons and occasions, and plan outfits ahead of busy mornings or trips. Photos stay stored in your private browser database alongside your account metadata, helping you track outfit wear counts and reuse pieces you already love without clutter or social sharing.',
    quickTip: 'Log an outfit wear once to automatically update your rotation history.',
    route: '/wardrobe',
  }),
  Object.freeze({
    id: 'private-diary',
    versionAdded: '1.0',
    title: 'Private Diary & Reflections',
    description:
      'Write freely in a calm, distraction-free journal with customizable paper styles, mood tags, searchable entries, and local drafts saved as you type. Every reflection stays strictly private to your account and hidden from Circle members and moderators, and optional AI reflection prompts only run when clicked.',
    quickTip: 'Switch between Warm Paper, Lined Notebook, or Dark Minimal inside Diary.',
    route: '/diary',
    targetSelector: '[data-today-card="Diary"]',
  }),
  Object.freeze({
    id: 'vision-board-2027',
    versionAdded: '1.0',
    title: '2027 Vision Board',
    description:
      'Anchor your year around a guiding quote, visual inspiration tiles, and meaningful milestones that connect directly back to your daily tasks. Pick from clean editorial or scrapbook templates, track your 365-day dot grid progress, and export custom lockscreen wallpapers whenever you want a fresh daily reminder.',
    quickTip: 'Pin your anchor quote so it greets you each morning in Today’s sky hero.',
    route: '/vision',
    targetSelector: '[data-today-card="Vision"]',
  }),
  Object.freeze({
    id: 'circle-vault-settings',
    versionAdded: '1.0',
    title: 'Circle Vault & Settings',
    description:
      'Personalize theme modes, frosted glass surfaces, dashboard card order, reminders, and full JSON or Markdown backups from Settings. If you join a Circle, shared accountability notes use browser-side end-to-end encryption so only invited members hold the key, and you can replay this tour anytime right here.',
    quickTip: 'Export a JSON or Markdown backup anytime from Settings to keep a local copy.',
    route: '/settings',
    targetSelector: '[data-tour-step="main-nav"]',
  }),
  Object.freeze({
    id: 'moderator-console',
    versionAdded: '1.0',
    title: 'Moderator Console',
    description:
      'Manage invite codes, review account statuses, and oversee workspace safety controls from your private Moderator Console. You never gain access to anyone’s private diary entries, personal logs, wardrobe photos, money balances, or Circle Vault keys, only workspace membership tools and moderation controls designed to protect account boundaries.',
    quickTip: 'Generate single-use invite codes here whenever welcoming a trusted member.',
    route: '/moderator',
    targetSelector: '[data-tour-step="main-nav"]',
    adminOnly: true,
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

export function getWelcomeDismissed(storage) {
  try {
    const store = resolveStorage(storage);
    if (!store) return false;
    return store.getItem(WELCOME_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setWelcomeDismissed(dismissed, storage) {
  const next = Boolean(dismissed);
  try {
    const store = resolveStorage(storage);
    if (store) {
      store.setItem(WELCOME_DISMISSED_KEY, next ? 'true' : 'false');
    }
  } catch {
    // Ignore storage errors (private browsing).
  }
  return next;
}

export function getVisibleTourSteps(user, steps = TOUR_STEPS) {
  const isAdmin = user?.role === 'admin';
  const adminRoute =
    typeof user?.admin_portal_path === 'string' && user.admin_portal_path.startsWith('/')
      ? user.admin_portal_path
      : '/moderator';

  return (Array.isArray(steps) ? steps : [])
    .filter((step) => !step?.adminOnly || isAdmin)
    .map((step) => (step?.adminOnly ? { ...step, route: adminRoute } : step));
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
