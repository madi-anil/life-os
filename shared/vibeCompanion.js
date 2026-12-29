import { isValidDateString, isValidHHMM, normalizeTimeString, timeToMinutes } from './dates.js';
import { daysUntilImportantDay } from './dayPlanner.js';

export const VIBE_PERSONALITIES = Object.freeze([
  'calm',
  'desi_witty',
  'flirty_playful',
  'tough_love',
]);

export const VIBE_FREQUENCIES = Object.freeze(['low', 'medium', 'lively']);

export const DEFAULT_VIBE_PREFS = Object.freeze({
  enabled: true,
  personality: 'desi_witty',
  frequency: 'medium',
  quietStart: '23:30',
  quietEnd: '07:30',
  absenceAlertsEnabled: true,
  customLines: Object.freeze([]),
});

const PERSONALITY_TONES = Object.freeze({
  calm: 'calm',
  desi_witty: 'witty',
  flirty_playful: 'playful',
  tough_love: 'direct',
});

const PERSONALITY_BANKS = Object.freeze({
  calm: Object.freeze([
    'One steady step is enough for this hour. Leave the rest to wait its turn.',
    'Unclench your jaw, drop your shoulders, and take one slow breath.',
    'Drink a glass of water before opening the next tab.',
    'Small quiet progress still counts as a real win today.',
    'Protect the next twenty minutes like a peaceful corner of the day.',
    'You do not need to finish everything at once — just the next clear thing.',
  ]),
  desi_witty: Object.freeze([
    'Chai check: sip first, solve problems second.',
    'Focus mode on — let drama sit in the pending queue.',
    'Even biryani needs dum time. Give your deep work ten uninterrupted minutes.',
    'Jugaad is cute, but finishing the top one task hits different.',
    'Hydrate like your mom is watching from the doorway.',
    'Close two noisy tabs and watch your brain find Wi-Fi again.',
  ]),
  flirty_playful: Object.freeze([
    'Look at you showing up looking effortlessly capable today.',
    'Knock out one task and consider it your main-character entrance.',
    'Quick reminder: you are way too sharp to let a messy list steal your mood.',
    'Give me twenty focused minutes and we can brag about it later.',
    'That calendar does not stand a chance against you when you lock in.',
    'Drink some water — glowing up requires basic maintenance, superstar.',
  ]),
  tough_love: Object.freeze([
    'Stop reorganizing the list and finish the hardest thing sitting on top.',
    'Motivation is optional. Starting for ten minutes is not.',
    'Close the distraction and earn the break you actually want.',
    'Future you is keeping receipts on what you postpone right now.',
    'Pick one priority, protect the clock, and ship it cleanly.',
    'No drifting. One honest push beats an hour of pretending to be busy.',
  ]),
});

const SEASONAL_LINES = Object.freeze({
  '01-01': Object.freeze({
    calm: Object.freeze([
      'Happy New Year — begin gently, with one honest intention you actually want to keep.',
      'A fresh page needs room to breathe. Start 2027 at a pace you can sustain.',
    ]),
    desi_witty: Object.freeze([
      'Happy New Year! Resolutions are cute — let us keep at least two alive past January.',
      'New year, fresh calendar — zero excuses, full chai energy.',
    ]),
    flirty_playful: Object.freeze([
      'Happy New Year, heartbreaker. Let us make 2027 unreasonably good to you.',
      'Fresh year, fresh sparkle — go steal the spotlight properly this time.',
    ]),
    tough_love: Object.freeze([
      'Happy New Year. Day one counts — set the standard right now.',
      'Fresh calendar means nothing without follow-through. Win today first.',
    ]),
  }),
  '02-14': Object.freeze({
    calm: Object.freeze([
      'Happy Valentine’s Day — save some quiet warmth for yourself today too.',
      'Whether you celebrate big or keep it simple, make space for kindness today.',
    ]),
    desi_witty: Object.freeze([
      "Valentine's Day hai — biryani + self-love beats everything else.",
      "Valentine's Day reminder: good food and zero stress never ghost you.",
    ]),
    flirty_playful: Object.freeze([
      'Happy Valentine’s Day — treat yourself like the absolute catch you are.',
      'Roses fade fast; showing up for yourself stays ridiculously attractive.',
    ]),
    tough_love: Object.freeze([
      'Valentine’s Day or not, keep your promises to yourself first.',
      'Show yourself real respect today — follow through on what matters.',
    ]),
  }),
});

const PRESENCE_LINES = Object.freeze({
  desi_witty: Object.freeze({
    drifting: 'Bro, your events are getting killed. Wake up.',
    long_gap: 'Bhai, full hibernation mode? Your events are getting killed — wake up.',
  }),
  calm: Object.freeze({
    drifting:
      'It has been a couple of quiet days. Whenever you are ready, let us gently reset your plan.',
    long_gap:
      'You have been away for a while — no guilt, just a clean slate whenever you want to begin again.',
  }),
  flirty_playful: Object.freeze({
    drifting: 'Missed you around here, stranger. Ready to come back and own today?',
    long_gap: 'Ghosting your own glow-up? Come back — your schedule has been waiting.',
  }),
  tough_love: Object.freeze({
    drifting: 'Two days off track is how streaks die. Show up and handle your next move.',
    long_gap: 'Excuses had their turn. Open the list, pick one win, and get back in the game.',
  }),
});

function resolvePersonality(personality) {
  return VIBE_PERSONALITIES.includes(personality) ? personality : DEFAULT_VIBE_PREFS.personality;
}

function parseMinutes(hhmm) {
  const normalized = normalizeTimeString(hhmm);
  if (!normalized || !isValidHHMM(normalized)) return null;
  return timeToMinutes(normalized);
}

function hashString(input) {
  let hash = 2166136261;
  const str = String(input);
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function selectCandidate(pool, lastMessageKey, seed) {
  if (!Array.isArray(pool) || pool.length === 0) return null;
  const filtered =
    lastMessageKey && pool.length > 1
      ? pool.filter((item) => item.key !== lastMessageKey)
      : pool;
  const activePool = filtered.length > 0 ? filtered : pool;

  const index =
    typeof seed === 'number' && Number.isFinite(seed)
      ? Math.abs(Math.trunc(seed)) % activePool.length
      : hashString(seed ?? 0) % activePool.length;
  return activePool[index];
}

function buildImportantDayText(day, personality) {
  const customNudge = String(day?.custom_nudge ?? day?.customNudge ?? '').trim();
  if (customNudge) return customNudge;

  const title = String(day?.title ?? day?.label ?? day?.name ?? 'Important Day').trim();
  const kind = String(day?.category ?? day?.kind ?? '').trim().toLowerCase();

  if (kind.includes('birth')) {
    if (personality === 'desi_witty') return `Today is ${title} — cake, wishes, zero delay!`;
    if (personality === 'flirty_playful') return `Happy ${title} — go steal the spotlight today.`;
    if (personality === 'tough_love') return `${title} is today. Do not miss sending your wishes.`;
    return `Today is ${title}. Take a warm moment to celebrate.`;
  }

  if (kind.includes('anniv')) {
    if (personality === 'desi_witty') return `${title} today — good vibes and sweet wishes due.`;
    if (personality === 'flirty_playful') return `Happy ${title} — make today feel extra memorable.`;
    if (personality === 'tough_love') return `${title} is here. Make time for it properly today.`;
    return `Marking ${title} today — pause and appreciate the milestone.`;
  }

  if (personality === 'desi_witty') return `Big day alert: ${title} is today!`;
  if (personality === 'flirty_playful') return `Today is all about ${title} — enjoy every minute.`;
  if (personality === 'tough_love') return `Do not forget: ${title} is today. Show up for it.`;
  return `Today is ${title}. Give it a quiet moment of celebration.`;
}

function buildMixedPool(personality, customLines) {
  const bankLines = PERSONALITY_BANKS[personality] || PERSONALITY_BANKS.desi_witty;
  const tone = PERSONALITY_TONES[personality] || 'witty';
  const cleanedCustom = Array.isArray(customLines)
    ? customLines.map((line) => (typeof line === 'string' ? line.trim() : '')).filter(Boolean)
    : [];

  const bankItems = bankLines.map((text, idx) => ({
    key: `bank:${personality}:${idx}`,
    text,
    tone,
    source: 'bank',
    personality,
  }));

  const customItems = cleanedCustom.map((text, idx) => ({
    key: `custom:${idx}:${hashString(text).toString(16)}`,
    text,
    tone: 'custom',
    source: 'custom',
    personality,
  }));

  if (customItems.length === 0) return bankItems;

  // Gently interleave custom lines with the personality bank so both rotate naturally.
  const mixed = [];
  let cIdx = 0;
  for (let bIdx = 0; bIdx < bankItems.length; bIdx += 1) {
    mixed.push(bankItems[bIdx]);
    if ((bIdx + 1) % 2 === 0 && cIdx < customItems.length) {
      mixed.push(customItems[cIdx]);
      cIdx += 1;
    }
  }
  while (cIdx < customItems.length) {
    mixed.push(customItems[cIdx]);
    cIdx += 1;
  }
  return mixed;
}

function resolvePresenceCta(entryRoute) {
  const normalized =
    typeof entryRoute === 'string'
      ? entryRoute.trim().split('?')[0].split('#')[0].replace(/\/+$/, '') || '/'
      : '/today';

  if (normalized === '/tracker' || normalized.startsWith('/tracker/')) {
    return { label: 'Open 2027 Tracker', to: '/tracker' };
  }
  if (normalized === '/wardrobe' || normalized.startsWith('/wardrobe/')) {
    return { label: 'Dress Me Dice', to: '/wardrobe' };
  }
  if (normalized === '/ai' || normalized.startsWith('/ai/')) {
    return { label: 'Ask AI', to: '/ai' };
  }
  return { label: 'Review Missed Events', to: '/today' };
}

/**
 * Checks whether `hhmm` falls within `[quietStart, quietEnd)` — handles both overnight wraps
 * (e.g. `23:30` to `07:30`) and same-day windows cleanly.
 */
export function isInQuietHours(hhmm, quietStart = '23:30', quietEnd = '07:30') {
  const nowMin = parseMinutes(hhmm);
  const startMin = parseMinutes(quietStart);
  const endMin = parseMinutes(quietEnd);

  if (nowMin === null || startMin === null || endMin === null) return false;
  if (startMin === endMin) return false;

  if (startMin < endMin) {
    return nowMin >= startMin && nowMin < endMin;
  }
  return nowMin >= startMin || nowMin < endMin;
}

/**
 * Classifies user absence duration (in days) into `'none' | 'day_plus' | 'drifting' | 'long_gap'`.
 */
export function getAbsenceTier(absenceDays) {
  const days = Number(absenceDays);
  if (!Number.isFinite(days) || days < 1) return 'none';
  if (days < 2) return 'day_plus';
  if (days < 5) return 'drifting';
  return 'long_gap';
}

/**
 * Picks a local, zero-network companion vibe message respecting enabled state and quiet hours.
 * Priority: (1) today's Important Day, (2) optional seasonal line on `01-01` / `02-14`,
 * (3) user `customLines` mixed gently with the selected personality bank.
 */
export function pickVibeMessage({
  hhmm = '12:00',
  todayISO = '2027-01-01',
  prefs = {},
  importantDays = [],
  lastMessageKey = '',
  seed = 0,
} = {}) {
  const merged = {
    ...DEFAULT_VIBE_PREFS,
    ...(prefs && typeof prefs === 'object' ? prefs : {}),
  };

  if (!merged.enabled) return null;
  if (isInQuietHours(hhmm, merged.quietStart, merged.quietEnd)) return null;

  const personality = resolvePersonality(merged.personality);

  // Priority 1: Today's Important Day
  const todayEvents = [];
  for (const day of Array.isArray(importantDays) ? importantDays : []) {
    if (!day || typeof day !== 'object') continue;
    const rawDate = day.event_date ?? day.eventDate ?? day.date ?? day.day_date ?? day.dayDate;
    const recurring = (day.recurring_yearly ?? day.recurringYearly) !== false;
    if (daysUntilImportantDay(rawDate, todayISO, recurring) !== 0) continue;

    const title = String(day.title ?? day.label ?? day.name ?? 'Important Day').trim();
    const idPart = day.id ?? rawDate;
    todayEvents.push({
      key: `important_day:${idPart}:${title}`,
      text: buildImportantDayText(day, personality),
      tone: 'celebration',
      source: 'important_day',
      personality,
    });
  }

  if (todayEvents.length > 0) {
    return selectCandidate(todayEvents, lastMessageKey, seed);
  }

  // Priority 2: Built-in optional seasonal/cultural lines (01-01, 02-14)
  if (isValidDateString(todayISO)) {
    const mmdd = todayISO.slice(5, 10);
    const seasonalByPersonality = SEASONAL_LINES[mmdd];
    if (seasonalByPersonality) {
      const lines = seasonalByPersonality[personality] || seasonalByPersonality.desi_witty;
      const pool = lines.map((text, idx) => ({
        key: `seasonal:${mmdd}:${personality}:${idx}`,
        text,
        tone: 'seasonal',
        source: 'seasonal',
        personality,
      }));
      return selectCandidate(pool, lastMessageKey, seed);
    }
  }

  // Priority 3: User custom lines gently mixed with personality bank
  const mixedPool = buildMixedPool(personality, merged.customLines);
  return selectCandidate(mixedPool, lastMessageKey, seed);
}

/**
 * Builds an absence wake-up nudge when `absenceDays >= 2`, outside quiet hours, and enabled.
 * Returns `null` when suppressed or when absence is under 2 days.
 */
export function buildPresenceNudge({
  absenceDays = 0,
  entryRoute = '/today',
  vibePersonality = 'desi_witty',
  customLines: _customLines = [],
  quietHours = { start: '23:30', end: '07:30' },
  hhmm = '10:00',
  enabled = true,
} = {}) {
  if (!enabled) return null;

  const qStart = quietHours?.start ?? DEFAULT_VIBE_PREFS.quietStart;
  const qEnd = quietHours?.end ?? DEFAULT_VIBE_PREFS.quietEnd;
  if (isInQuietHours(hhmm, qStart, qEnd)) return null;

  const days = Number(absenceDays);
  if (!Number.isFinite(days) || days < 2) return null;

  const tier = getAbsenceTier(days);
  const personality = resolvePersonality(vibePersonality);
  const message =
    PRESENCE_LINES[personality]?.[tier] || PRESENCE_LINES.desi_witty.drifting;

  return {
    tier,
    absenceDays: days,
    message,
    cta: resolvePresenceCta(entryRoute),
    personality,
  };
}
