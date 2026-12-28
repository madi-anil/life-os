import { DEFAULT_TIMEZONE, todayInTz } from './dates.js';

export const MORNING_BRIEF_MIN_CARDS = 3;
export const MORNING_BRIEF_MAX_CARDS = 4;
export const MORNING_BRIEF_MAX_SELFIES = 3;
export const MORNING_BRIEF_MAX_SELFIE_PX = 512;

export const MORNING_BRIEF_LANGUAGES = Object.freeze([
  { id: 'en', label: 'English', active: true, note: 'Active now' },
  { id: 'te', label: 'Telugu (తెలుగు)', active: false, note: 'Coming soon — locked block' },
  { id: 'hi', label: 'Hindi (हिन्दी)', active: false, note: 'Coming soon — locked block' },
]);

function fallbackUuid() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createDefaultMorningBriefState() {
  return {
    language: 'en',
    sources: {
      localTasks: true,
      localHabits: true,
      localMood: true,
      localVision: true,
      googleCalendar: false, // Privacy-first: off by default
      googleTasks: false, // Privacy-first: off by default
    },
    tuneNote: '',
    lastBrewedDate: null,
    cards: [],
    library: [],
    selfies: [],
  };
}

export function sanitizeMorningBriefSources(input) {
  const defaults = createDefaultMorningBriefState().sources;
  return {
    localTasks: typeof input?.localTasks === 'boolean' ? input.localTasks : defaults.localTasks,
    localHabits: typeof input?.localHabits === 'boolean' ? input.localHabits : defaults.localHabits,
    localMood: typeof input?.localMood === 'boolean' ? input.localMood : defaults.localMood,
    localVision: typeof input?.localVision === 'boolean' ? input.localVision : defaults.localVision,
    googleCalendar: input?.googleCalendar === true,
    googleTasks: input?.googleTasks === true,
  };
}

export function isLanguageEnabled(lang) {
  return lang === 'en';
}

export function normalizeMorningBriefCards(
  rawCards,
  dateISO = todayInTz(new Date(), DEFAULT_TIMEZONE),
) {
  if (!Array.isArray(rawCards)) return [];
  const palette = ['#e2a857', '#6ec5b8', '#7aa2f7', '#34d399'];
  return rawCards.slice(0, MORNING_BRIEF_MAX_CARDS).map((item, idx) => {
    const obj = item && typeof item === 'object' ? item : {};
    const headline = String(obj.headline || obj.title || `Morning Idea ${idx + 1}`)
      .trim()
      .slice(0, 90);
    const summary = String(
      obj.summary || obj.spokenNote || 'Take one calm, intentional step today.',
    )
      .trim()
      .slice(0, 320);
    const category = String(obj.category || 'Daily Plan')
      .trim()
      .slice(0, 32);
    const scenePrompt = String(
      obj.scenePrompt ||
        `Editorial morning illustration for "${headline}", warm natural sunrise light, calm atmosphere.`,
    )
      .trim()
      .slice(0, 280);
    const checklistRaw = Array.isArray(obj.checklist) ? obj.checklist : [];
    const checklist = checklistRaw
      .map((c) => String(c || '').trim())
      .filter(Boolean)
      .slice(0, 3);
    return {
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : fallbackUuid(),
      date: dateISO,
      category,
      headline,
      summary,
      checklist: checklist.length > 0 ? checklist : [`Spend 15 minutes on: ${headline}`],
      scenePrompt,
      accentColor:
        typeof obj.accentColor === 'string' && obj.accentColor.startsWith('#')
          ? obj.accentColor
          : palette[idx % palette.length],
      language: 'en',
      rating: null,
      saved: false,
    };
  });
}

export function buildLocalPreviewBrief(dateISO, tasksCount, habitsCount, northStarTitle) {
  return normalizeMorningBriefCards(
    [
      {
        category: 'Focus Anchor',
        headline:
          tasksCount > 0
            ? `Clear your top ${Math.min(2, tasksCount)} task${tasksCount === 1 ? '' : 's'} early`
            : 'Shape a calm, open morning',
        summary:
          'Protect your first quiet hour before checking messages so momentum starts on your terms.',
        checklist: ['Pick one primary outcome', 'Mute non-urgent pings for 45 min'],
        scenePrompt:
          'Warm sunrise over a quiet wooden desk with notebook and ceramic cup, editorial illustration.',
      },
      {
        category: 'Rhythm & Body',
        headline:
          habitsCount > 0
            ? 'Keep your core streak gentle and steady'
            : 'Add one tiny 10-minute reset habit',
        summary:
          'Pair a short stretch, calm yoga breathing, and a regular meal break to protect energy all day.',
        checklist: ['5 minutes calm breathing', 'Step away for lunch on time'],
        scenePrompt:
          'Soft morning sunlight on a peaceful indoor yoga mat with plants, minimal calm art style.',
      },
      {
        category: 'North Star',
        headline: northStarTitle
          ? `One nudge toward "${northStarTitle}"`
          : 'Set one intention worth keeping',
        summary: 'Small daily actions compound faster than big weekend pushes.',
        checklist: [
          'Spend 15 min on your Vision Board goal',
          'Save one reflection note tonight',
        ],
        scenePrompt:
          'Golden horizon path overlooking serene hills, hopeful calm editorial illustration.',
      },
    ],
    dateISO,
  );
}

/**
 * Builds the server-side Gemini prompt for Morning Brief generation (English only).
 */
export function buildMorningBriefPrompt({
  context = {},
  tuneNote = '',
  likedTopics = [],
  dislikedTopics = [],
} = {}) {
  return [
    'Generate a calm, practical Morning Brief with 3 to 4 finite cards in English.',
    'Return ONLY a JSON array of objects with keys: category, headline, summary, checklist (array of 1-3 short strings), scenePrompt, accentColor.',
    `Context: ${JSON.stringify(context)}`,
    tuneNote ? `User tune note: ${String(tuneNote).slice(0, 200)}` : '',
    likedTopics?.length ? `Liked topics: ${likedTopics.slice(0, 10).join(', ')}` : '',
    dislikedTopics?.length ? `Avoid topics: ${dislikedTopics.slice(0, 10).join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
