import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REMINDER_PREFS,
  DEFAULT_USER_PREFERENCES,
  MOOD_PIXELS,
  collectDueReminders,
  dailyLogPutSchema,
  normalizeUserPreferences,
  userPreferencesUpdateSchema,
} from '@life-os/shared';
import {
  FLASHCARD_DATE_KEY,
  FLASHCARD_SNOOZE_KEY,
  markFlashcardSeenToday,
  shouldCheckCarryOver,
  snoozeFlashcardUntilEvening,
} from '../../../client/src/lib/flashcard.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
  };
}

describe('Phase 2 schemas and preferences', () => {
  it('supports 6 mood pixels including peak_great and bath_done boolean', () => {
    expect(MOOD_PIXELS).toEqual(['peak_great', 'great', 'good', 'okay', 'low', 'rough']);
    expect(dailyLogPutSchema.safeParse({ mood_pixel: 'peak_great', bath_done: true }).success).toBe(
      true,
    );
    expect(dailyLogPutSchema.safeParse({ bath_done: 'yes' }).success).toBe(false);
  });

  it('defaults Extra Add-ons to OFF and normalizes/validates userPreferencesUpdateSchema', () => {
    expect(DEFAULT_USER_PREFERENCES).toEqual({
      waterReminder: {
        enabled: false,
        targetGlasses: 8,
        startTime: '09:00',
        endTime: '21:00',
        intervalMin: 90,
      },
      bathReminder: {
        enabled: false,
        time: '08:00',
      },
    });

    expect(normalizeUserPreferences({})).toEqual(DEFAULT_USER_PREFERENCES);
    expect(
      userPreferencesUpdateSchema.safeParse({
        waterReminder: { enabled: true, targetGlasses: 10, startTime: '08:00', endTime: '20:00' },
      }).success,
    ).toBe(true);

    // Reject empty update and inverted window
    expect(userPreferencesUpdateSchema.safeParse({}).success).toBe(false);
    expect(
      userPreferencesUpdateSchema.safeParse({
        waterReminder: { startTime: '21:00', endTime: '09:00' },
      }).success,
    ).toBe(false);
  });

  it('fires opt-in water interval nudges and daily bath reminders in Asia/Kolkata', () => {
    // 10:30 IST -> 2027-02-10T05:00:00.000Z (90 min after 09:00 start -> slot 1)
    const morning = new Date('2027-02-10T05:00:00.000Z');
    const userPrefs = {
      waterReminder: {
        enabled: true,
        targetGlasses: 8,
        startTime: '09:00',
        endTime: '21:00',
        intervalMin: 90,
      },
      bathReminder: { enabled: true, time: '08:00' },
    };

    const due = collectDueReminders({
      now: morning,
      timeZone: 'Asia/Kolkata',
      prefs: { ...DEFAULT_REMINDER_PREFS, enabled: false },
      userPrefs,
      todayLog: { water_count: 3, bath_done: false },
    });

    expect(due.map((d) => d.kind)).toEqual(['addon-water', 'addon-bath']);
    expect(due[0]).toMatchObject({ key: 'addon:water:2027-02-10:1', ctaLabel: '+1 glass' });
    expect(due[1]).toMatchObject({ key: 'addon:bath:2027-02-10', ctaLabel: 'Log bath' });

    // Target met + bath logged + already dismissed -> []
    expect(
      collectDueReminders({
        now: morning,
        timeZone: 'Asia/Kolkata',
        prefs: { ...DEFAULT_REMINDER_PREFS, enabled: false },
        userPrefs,
        todayLog: { water_count: 8, bath_done: true },
      }),
    ).toEqual([]);
  });
});

describe('Phase 2 login carry-over flashcard timing & snooze helpers', () => {
  it('shows once per day in IST, respects evening snooze until 18:00 IST, and hides when dismissed', () => {
    expect(FLASHCARD_DATE_KEY).toBe('lifeos_flashcard_date');
    expect(FLASHCARD_SNOOZE_KEY).toBe('lifeos_flashcard_snooze_until');

    const storage = createMemoryStorage();
    const middayIst = new Date('2027-03-10T06:30:00.000Z'); // 12:00 IST
    const eveningIst = new Date('2027-03-10T12:35:00.000Z'); // 18:05 IST

    expect(shouldCheckCarryOver({ todayStr: '2027-03-10', now: middayIst, storage })).toBe(true);

    snoozeFlashcardUntilEvening('2027-03-10', storage);
    expect(shouldCheckCarryOver({ todayStr: '2027-03-10', now: middayIst, storage })).toBe(false);
    expect(shouldCheckCarryOver({ todayStr: '2027-03-10', now: eveningIst, storage })).toBe(true);

    markFlashcardSeenToday('2027-03-10', storage);
    expect(shouldCheckCarryOver({ todayStr: '2027-03-10', now: eveningIst, storage })).toBe(false);
    expect(shouldCheckCarryOver({ todayStr: '2027-03-11', now: middayIst, storage })).toBe(true);
  });
});
