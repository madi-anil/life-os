export const DIARY_TEMPLATE_OPTIONS = [
  {
    id: 'blank',
    label: 'Blank',
    starterTitle: '',
    starterContent: '',
  },
  {
    id: 'three_good_things',
    label: '3 Good Things',
    starterTitle: 'Three good things today',
    starterContent: '1. \n2. \n3. \n\nWhy they mattered:\n',
  },
  {
    id: 'morning_night',
    label: 'Morning/Night',
    starterTitle: 'Morning & Night Check-in',
    starterContent:
      'Morning intention:\n- \n\nOne thing I want to let go of:\n- \n\nNight reflection:\n- ',
  },
  {
    id: 'custom',
    label: 'Custom',
    starterTitle: 'Personal note',
    starterContent: '',
  },
];

export const DIARY_THEME_OPTIONS = [
  { id: 'dark_minimal', label: 'Dark Minimal', className: 'diary-theme-dark-minimal' },
  { id: 'warm_paper', label: 'Warm Paper', className: 'diary-theme-warm-paper' },
  { id: 'lined_notebook', label: 'Lined Notebook', className: 'diary-theme-lined-notebook' },
];

export const DIARY_FONT_OPTIONS = [
  { id: 'sans', label: 'Sans', className: 'diary-font-sans' },
  { id: 'serif', label: 'Serif', className: 'diary-font-serif' },
  { id: 'mono', label: 'Mono', className: 'diary-font-mono' },
];

export function diaryDraftStorageKey(userId, date) {
  return `life-os-diary-draft:${userId || 'anon'}:${date || 'unknown'}`;
}

export function loadDiaryDraft(userId, date, storage = globalThis.localStorage) {
  if (!storage || !userId || !date) return null;
  try {
    const raw = storage.getItem(diaryDraftStorageKey(userId, date));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDiaryDraft(userId, date, draft, storage = globalThis.localStorage) {
  if (!storage || !userId || !date) return false;
  try {
    storage.setItem(
      diaryDraftStorageKey(userId, date),
      JSON.stringify({
        ...draft,
        savedAt: new Date().toISOString(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function clearDiaryDraft(userId, date, storage = globalThis.localStorage) {
  if (!storage || !userId || !date) return false;
  try {
    storage.removeItem(diaryDraftStorageKey(userId, date));
    return true;
  } catch {
    return false;
  }
}

export function normalizeDiaryTagInput(raw) {
  return String(raw || '')
    .trim()
    .replace(/^#+/, '')
    .trim()
    .toLowerCase();
}
