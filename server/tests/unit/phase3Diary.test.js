import { describe, expect, it } from 'vitest';
import {
  DIARY_FONTS,
  DIARY_TEMPLATES,
  DIARY_THEMES,
  diaryCreateSchema,
  diaryQuerySchema,
  diaryUpdateSchema,
  normalizeUserPreferences,
  userPreferencesUpdateSchema,
} from '@life-os/shared';
import {
  DIARY_TEMPLATE_OPTIONS,
  clearDiaryDraft,
  diaryDraftStorageKey,
  loadDiaryDraft,
  normalizeDiaryTagInput,
  saveDiaryDraft,
} from '../../../client/src/lib/diaryDrafts.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('Phase 3 diary schemas and helpers', () => {
  it('defines valid diary templates, themes, and fonts', () => {
    expect(DIARY_TEMPLATES).toEqual(['blank', 'three_good_things', 'morning_night', 'custom']);
    expect(DIARY_THEMES).toEqual(['dark_minimal', 'warm_paper', 'lined_notebook']);
    expect(DIARY_FONTS).toEqual(['sans', 'serif', 'mono']);
    expect(DIARY_TEMPLATE_OPTIONS.map((t) => t.id)).toEqual([...DIARY_TEMPLATES]);
  });

  it('validates diaryCreateSchema and normalizes tags', () => {
    const parsed = diaryCreateSchema.parse({
      entry_date: '2026-12-26',
      title: ' Quiet evening ',
      content: 'Good tea and a book.',
      template_type: 'three_good_things',
      mood_emoji: '🤩',
      tags: ['#Travel', ' Friends ', 'calm'],
      theme_preset: 'warm_paper',
      font_preset: 'serif',
    });

    expect(parsed.title).toBe('Quiet evening');
    expect(parsed.tags).toEqual(['travel', 'friends', 'calm']);
    expect(parsed.theme_preset).toBe('warm_paper');
    expect(parsed.font_preset).toBe('serif');
  });

  it('rejects empty diaryUpdateSchema and invalid presets', () => {
    expect(diaryUpdateSchema.safeParse({}).success).toBe(false);
    expect(
      diaryCreateSchema.safeParse({ entry_date: '2026-12-26', theme_preset: 'neon' }).success,
    ).toBe(false);
    expect(diaryQuerySchema.safeParse({ month: '2026-12', q: 'tea' }).success).toBe(true);
    expect(diaryQuerySchema.safeParse({ date: 'not-a-date' }).success).toBe(false);
  });

  it('merges diary preferences in userPreferencesUpdateSchema and normalizeUserPreferences', () => {
    const parsed = userPreferencesUpdateSchema.parse({
      diary: { themePreset: 'lined_notebook', fontPreset: 'mono' },
    });
    expect(parsed.diary).toEqual({ themePreset: 'lined_notebook', fontPreset: 'mono' });

    const normalized = normalizeUserPreferences({
      diary: { themePreset: 'warm_paper' },
    });
    expect(normalized.diary).toEqual({ themePreset: 'warm_paper', fontPreset: 'sans' });
  });

  it('saves, loads, and clears local diary drafts per user and date', () => {
    const storage = createMemoryStorage();
    expect(diaryDraftStorageKey('u1', '2026-12-26')).toBe('life-os-diary-draft:u1:2026-12-26');

    expect(
      saveDiaryDraft(
        'u1',
        '2026-12-26',
        { title: 'Offline note', content: 'Train ride', tags: ['travel'] },
        storage,
      ),
    ).toBe(true);

    const loaded = loadDiaryDraft('u1', '2026-12-26', storage);
    expect(loaded.title).toBe('Offline note');
    expect(loaded.content).toBe('Train ride');
    expect(loaded.tags).toEqual(['travel']);
    expect(loadDiaryDraft('u2', '2026-12-26', storage)).toBeNull();

    clearDiaryDraft('u1', '2026-12-26', storage);
    expect(loadDiaryDraft('u1', '2026-12-26', storage)).toBeNull();
    expect(normalizeDiaryTagInput('  #Goa Trip ')).toBe('goa trip');
  });
});
