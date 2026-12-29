import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as shared from '@life-os/shared';
import * as viteConfig from '../../../client/vite.config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

function makeCard(id, overrides = {}) {
  return {
    id,
    date: '2026-12-29',
    category: 'Focus Anchor',
    headline: `Headline ${id}`,
    summary: `Summary for ${id}`,
    checklist: ['Step one'],
    scenePrompt: `Warm sunrise scene for ${id}`,
    accentColor: '#e2a857',
    language: 'en',
    rating: null,
    saved: false,
    ...overrides,
  };
}

describe('Reference Merge Extras — Morning Brief state helpers', () => {
  it('saves from cards, unsaves from cards/library, and enforces the 40-card library cap', () => {
    const { toggleSaveBriefCardInState } = shared;
    expect(typeof toggleSaveBriefCardInState).toBe('function');

    const c1 = makeCard('c1');
    const c2 = makeCard('c2', { category: 'Rhythm & Body' });
    const initial = { cards: [c1, c2], library: [] };

    // Save c1 from cards
    const savedRes = toggleSaveBriefCardInState(initial, 'c1');
    expect(savedRes.changed).toBe(true);
    expect(savedRes.saved).toBe(true);
    expect(savedRes.morningBrief.cards.find((c) => c.id === 'c1')?.saved).toBe(true);
    expect(savedRes.morningBrief.cards.find((c) => c.id === 'c2')?.saved).toBe(false);
    expect(savedRes.morningBrief.library).toHaveLength(1);
    expect(savedRes.morningBrief.library[0].id).toBe('c1');
    expect(savedRes.morningBrief.library[0].saved).toBe(true);

    // Unsave c1 toggles saved: false in cards and removes from library
    const unsavedRes = toggleSaveBriefCardInState(savedRes.morningBrief, 'c1');
    expect(unsavedRes.changed).toBe(true);
    expect(unsavedRes.saved).toBe(false);
    expect(unsavedRes.morningBrief.cards.find((c) => c.id === 'c1')?.saved).toBe(false);
    expect(unsavedRes.morningBrief.library).toHaveLength(0);

    // Unsave a card present only in library (not in current today's cards)
    const libOnlyState = {
      cards: [c2],
      library: [makeCard('old-lib-1', { saved: true })],
    };
    const unsaveLibOnly = toggleSaveBriefCardInState(libOnlyState, 'old-lib-1');
    expect(unsaveLibOnly.changed).toBe(true);
    expect(unsaveLibOnly.saved).toBe(false);
    expect(unsaveLibOnly.morningBrief.library).toHaveLength(0);
    expect(unsaveLibOnly.morningBrief.cards).toEqual([c2]);

    // Missing cardId leaves state unchanged
    const missingRes = toggleSaveBriefCardInState(initial, 'non-existent');
    expect(missingRes.changed).toBe(false);
    expect(missingRes.saved).toBe(false);

    // 40-card library cap (newest prepended, oldest dropped)
    const fullLibrary = Array.from({ length: 40 }, (_, i) =>
      makeCard(`lib-${i + 1}`, { saved: true }),
    );
    const cappedState = {
      cards: [makeCard('new-card')],
      library: fullLibrary,
    };
    const cappedRes = toggleSaveBriefCardInState(cappedState, 'new-card');
    expect(cappedRes.saved).toBe(true);
    expect(cappedRes.morningBrief.library).toHaveLength(40);
    expect(cappedRes.morningBrief.library[0].id).toBe('new-card');
    expect(cappedRes.morningBrief.library.some((c) => c.id === 'lib-40')).toBe(false);
  });

  it('rates cards up/down, toggles off on repeat click, syncs cards & library, and recomputes topics strictly', () => {
    const { rateBriefCardInState } = shared;
    expect(typeof rateBriefCardInState).toBe('function');

    const c1 = makeCard('c1', { category: 'Deep Work', saved: true });
    const c2 = makeCard('c2', { category: 'Hydration' });
    const state = {
      cards: [c1, c2],
      library: [{ ...c1 }],
    };

    // Rate c1 up -> synced in cards & library, likedTopics updated
    const upRes = rateBriefCardInState(state, 'c1', 'up');
    expect(upRes.morningBrief.cards.find((c) => c.id === 'c1')?.rating).toBe('up');
    expect(upRes.morningBrief.library.find((c) => c.id === 'c1')?.rating).toBe('up');
    expect(upRes.likedTopics).toEqual(['Deep Work']);
    expect(upRes.dislikedTopics).toEqual([]);

    // Rate c2 down
    const downRes = rateBriefCardInState(upRes.morningBrief, 'c2', 'down');
    expect(downRes.morningBrief.cards.find((c) => c.id === 'c2')?.rating).toBe('down');
    expect(downRes.likedTopics).toEqual(['Deep Work']);
    expect(downRes.dislikedTopics).toEqual(['Hydration']);

    // Clicking 'up' again on c1 toggles it to null and clears Deep Work from likedTopics
    const toggleOffUp = rateBriefCardInState(downRes.morningBrief, 'c1', 'up');
    expect(toggleOffUp.morningBrief.cards.find((c) => c.id === 'c1')?.rating).toBeNull();
    expect(toggleOffUp.morningBrief.library.find((c) => c.id === 'c1')?.rating).toBeNull();
    expect(toggleOffUp.likedTopics).toEqual([]);
    expect(toggleOffUp.dislikedTopics).toEqual(['Hydration']);

    // Clicking 'down' again on c2 clears the last rated card -> both topic arrays empty
    const toggleOffDown = rateBriefCardInState(toggleOffUp.morningBrief, 'c2', 'down');
    expect(toggleOffDown.morningBrief.cards.find((c) => c.id === 'c2')?.rating).toBeNull();
    expect(toggleOffDown.likedTopics).toEqual([]);
    expect(toggleOffDown.dislikedTopics).toEqual([]);
  });

  it('deduplicates topic preferences across cards + library (cards overriding library) and handles fallback', () => {
    const { extractBriefTopicPreferences } = shared;
    expect(typeof extractBriefTopicPreferences).toBe('function');

    // Same id in both cards and library: cards entry must override library entry
    const cards = [
      makeCard('c1', { category: 'Focus', rating: 'down' }),
      makeCard('c2', { category: 'Sleep', rating: 'up' }),
      makeCard('c3', { category: 'Sleep', rating: 'up' }),
    ];
    const library = [
      makeCard('c1', { category: 'Focus', rating: 'up', saved: true }),
      makeCard('lib-only', { category: 'Mobility', rating: 'up', saved: true }),
    ];

    const derived = extractBriefTopicPreferences(cards, library, ['FallbackLike'], ['FallbackAvoid']);
    expect(derived.likedTopics).toHaveLength(2);
    expect(new Set(derived.likedTopics)).toEqual(new Set(['Sleep', 'Mobility']));
    expect(derived.dislikedTopics).toEqual(['Focus']);

    // If card in cards overrides library rating back to null, stale library rating does not leak
    const cleared = extractBriefTopicPreferences(
      [makeCard('c1', { category: 'Focus', rating: null })],
      [makeCard('c1', { category: 'Focus', rating: 'up', saved: true })],
    );
    expect(cleared).toEqual({ likedTopics: [], dislikedTopics: [] });

    // Fallback used ONLY when no rated cards exist in cards or library
    const withFallback = extractBriefTopicPreferences(
      [makeCard('unrated', { rating: null })],
      [],
      ['  Calm Mornings ', '', 'Deep Work'],
      ['Doomscroll'],
    );
    expect(withFallback).toEqual({
      likedTopics: ['Calm Mornings', 'Deep Work'],
      dislikedTopics: ['Doomscroll'],
    });
  });
});

describe('Reference Merge Extras — Alarm & Snooze helpers', () => {
  it('clamps snooze minutes to [1, 60] with fallback 10 for non-finite values', () => {
    const { clampSnoozeMinutes } = shared;
    expect(typeof clampSnoozeMinutes).toBe('function');

    expect(clampSnoozeMinutes(0)).toBe(1);
    expect(clampSnoozeMinutes(-5)).toBe(1);
    expect(clampSnoozeMinutes(61)).toBe(60);
    expect(clampSnoozeMinutes(15.4)).toBe(15);
    expect(clampSnoozeMinutes(15)).toBe(15);
    expect(clampSnoozeMinutes('25')).toBe(25);
    expect(clampSnoozeMinutes(Number.NaN)).toBe(10);
    expect(clampSnoozeMinutes(undefined)).toBe(10);
    expect(clampSnoozeMinutes('not-a-number')).toBe(10);
    expect(clampSnoozeMinutes(undefined, 15)).toBe(15);
  });

  it('defaults alarmRepeat to true unless explicitly false', () => {
    const { getAlarmRepeatPref } = shared;
    expect(typeof getAlarmRepeatPref).toBe('function');

    expect(getAlarmRepeatPref(undefined)).toBe(true);
    expect(getAlarmRepeatPref({})).toBe(true);
    expect(getAlarmRepeatPref({ alarmRepeat: true })).toBe(true);
    expect(getAlarmRepeatPref({ alarmRepeat: false })).toBe(false);
  });
});

describe('Reference Merge Extras — PWA Manifest & Vite config', () => {
  it('exports PWA_MANIFEST with 4 quick-jump shortcuts, display_override, maskable icon, and valid files in client/public', () => {
    const { PWA_MANIFEST, parseEnvValue } = viteConfig;
    expect(PWA_MANIFEST).toBeDefined();
    expect(PWA_MANIFEST.start_url).toBe('/today');

    expect(Array.isArray(PWA_MANIFEST.display_override)).toBe(true);
    expect(PWA_MANIFEST.display_override).toContain('standalone');

    expect(Array.isArray(PWA_MANIFEST.shortcuts)).toBe(true);
    expect(PWA_MANIFEST.shortcuts).toHaveLength(4);
    expect(PWA_MANIFEST.shortcuts.map((s) => s.url)).toEqual([
      '/today',
      '/morning-brief',
      '/tasks',
      '/board',
    ]);

    expect(Array.isArray(PWA_MANIFEST.icons)).toBe(true);
    expect(PWA_MANIFEST.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ src: '/pwa-192x192.png' }),
        expect.objectContaining({ src: '/pwa-512x512.png' }),
        expect.objectContaining({ src: '/pwa-maskable-512x512.png', purpose: 'maskable' }),
      ]),
    );

    const iconSrcs = [
      ...PWA_MANIFEST.icons.map((i) => i.src),
      ...PWA_MANIFEST.shortcuts.flatMap((s) => (s.icons || []).map((i) => i.src)),
    ];
    for (const src of iconSrcs) {
      const publicPath = path.join(REPO_ROOT, 'client/public', src.replace(/^\//, ''));
      expect(fs.existsSync(publicPath), `Missing public icon: ${src}`).toBe(true);
    }

    expect(parseEnvValue('"hello" # comment')).toBe('hello');
  });
});

describe('Reference Merge Extras — EveningWrapUp timezone tomorrow date math', () => {
  it('computes tomorrow across month and year boundaries in Asia/Kolkata', () => {
    const { shiftDays, todayInTz } = shared;

    // 2026-12-31 18:00 IST -> 2026-12-31 -> +1 day = 2027-01-01
    const yearEndIST = new Date('2026-12-31T18:00:00+05:30');
    const todayYearEnd = todayInTz(yearEndIST, 'Asia/Kolkata');
    expect(todayYearEnd).toBe('2026-12-31');
    expect(shiftDays(todayYearEnd, 1)).toBe('2027-01-01');

    // 2026-12-31 19:00 UTC is already 2027-01-01 00:30 IST -> +1 day = 2027-01-02
    const afterMidnightIST = new Date('2026-12-31T19:00:00Z');
    const todayJan1 = todayInTz(afterMidnightIST, 'Asia/Kolkata');
    expect(todayJan1).toBe('2027-01-01');
    expect(shiftDays(todayJan1, 1)).toBe('2027-01-02');

    // Month & leap-year boundaries
    expect(shiftDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(shiftDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(shiftDays('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('Reference Merge Extras — Static UI & asset contracts', () => {
  it('keeps Telugu (te) and Hindi (hi) locked in MorningBrief.jsx', () => {
    const { isLanguageEnabled, MORNING_BRIEF_LANGUAGES } = shared;
    expect(isLanguageEnabled('en')).toBe(true);
    expect(isLanguageEnabled('te')).toBe(false);
    expect(isLanguageEnabled('hi')).toBe(false);
    expect(MORNING_BRIEF_LANGUAGES.find((l) => l.id === 'te')?.active).toBe(false);
    expect(MORNING_BRIEF_LANGUAGES.find((l) => l.id === 'hi')?.active).toBe(false);

    const morningBriefSrc = readRepoFile('client/src/pages/MorningBrief.jsx');
    expect(morningBriefSrc).toContain('MORNING_BRIEF_LANGUAGES');
    expect(morningBriefSrc).toContain('isLanguageEnabled');
    expect(morningBriefSrc).toMatch(/disabled=\{!enabled\}/);
  });

  it('uses /pwa-192x192.png (never /icons/pwa-192x192.png) for notifications', () => {
    const files = [
      'client/src/components/AlarmWatcher.jsx',
      'client/src/components/SettingsCircleExtras.jsx',
      'client/src/lib/reminders.js',
    ];
    for (const file of files) {
      const src = readRepoFile(file);
      expect(src, `${file} should reference /pwa-192x192.png`).toContain('/pwa-192x192.png');
      expect(src, `${file} must not reference stale /icons/pwa-192x192.png`).not.toContain(
        '/icons/pwa-192x192.png',
      );
    }
  });

  it('keeps CirclePinGate.jsx heading distinct from <h1>Sync Vault</h1>', () => {
    const circleSrc = readRepoFile('client/src/pages/Circle.jsx');
    const pinGateSrc = readRepoFile('client/src/components/CirclePinGate.jsx');

    expect(circleSrc).toMatch(/<h1\b[^>]*>\s*Sync Vault\s*<\/h1>/);
    expect(pinGateSrc).not.toMatch(/<h1\b/i);
    expect(pinGateSrc).toMatch(/<h3\b[^>]*>[\s\S]*Unlock with Personal PIN[\s\S]*<\/h3>/);
  });
});
