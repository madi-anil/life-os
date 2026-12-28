import { describe, expect, it } from 'vitest';
import {
  CIRCLE_MAX_MEMBERS,
  CIRCLE_MIN_MEMBERS,
  MORNING_BRIEF_LANGUAGES,
  MORNING_BRIEF_MAX_CARDS,
  PRIVATE_STATE_FIELDS,
  buildLocalPreviewBrief,
  buildMorningBriefPrompt,
  canRegisterNewMember,
  clampCircleCapacity,
  computePersonalWeeklyRecap,
  decryptJsonWithPassphrase,
  encryptJsonWithPassphrase,
  evaluateCustomAlarms,
  evaluateMealBreaks,
  getMoodScore,
  getNextAlarmTrigger,
  getUserStorageKey,
  getWeekDates,
  isEncryptedEnvelope,
  isLanguageEnabled,
  isValidHHMM,
  isValidPin,
  isValidUsername,
  normalizeMorningBriefCards,
  normalizeUsername,
  sanitizeMorningBriefSources,
  shiftDays,
  stripPrivateFieldsForModerator,
  validateBackupJson,
} from '@life-os/shared';
import { ALARM_SOUNDS, getAlarmSoundMeta, isValidAlarmSoundId } from '../../../client/src/lib/alarmAudio.js';
import { SOUNDSCAPE_PRESETS } from '../../../client/src/lib/soundscape.js';
import { detectInstallTip } from '../../../client/src/lib/installTip.js';

describe('Reference Merge Phase 2 pure logic', () => {
  it('validates HH:MM and shifts dates safely', () => {
    expect(isValidHHMM('')).toBe(false);
    expect(isValidHHMM('24:00')).toBe(false);
    expect(isValidHHMM('9:05')).toBe(false);
    expect(isValidHHMM('12:60')).toBe(false);
    expect(isValidHHMM('00:00')).toBe(true);
    expect(isValidHHMM('07:30')).toBe(true);
    expect(isValidHHMM('23:59')).toBe(true);
    expect(shiftDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('encrypts/decrypts private slice with AES-256-GCM and strips private fields', async () => {
    const secretSlice = {
      diary: [{ id: 'd1', text: 'Private note' }],
      expenses: [{ id: 'e1', amount: 450 }],
      icks: [{ id: 'i1', title: 'Doomscroll' }],
    };
    const envelope = await encryptJsonWithPassphrase(secretSlice, '4321', 'alice');
    expect(isEncryptedEnvelope(envelope)).toBe(true);
    expect(JSON.stringify(envelope)).not.toContain('Private note');

    const decrypted = await decryptJsonWithPassphrase(envelope, '4321', 'alice');
    expect(decrypted).toEqual(secretSlice);

    await expect(decryptJsonWithPassphrase(envelope, '9999', 'alice')).rejects.toThrow();

    const full = {
      tasks: [{ id: 't1' }],
      diary: secretSlice.diary,
      expenses: secretSlice.expenses,
      budgets: [],
      bills: [],
      icks: secretSlice.icks,
      briefSelfies: ['data:image/jpeg;base64,abc'],
      diaryDraft: 'draft',
    };
    const stripped = stripPrivateFieldsForModerator(full);
    expect(stripped.tasks).toEqual([{ id: 't1' }]);
    for (const field of PRIVATE_STATE_FIELDS) {
      expect(stripped[field]).toBeUndefined();
    }
  });

  it('enforces 10-20 friend circle rules and isolated storage keys', () => {
    expect(CIRCLE_MIN_MEMBERS).toBe(10);
    expect(CIRCLE_MAX_MEMBERS).toBe(20);
    expect(clampCircleCapacity(2)).toBe(10);
    expect(clampCircleCapacity(99)).toBe(20);
    expect(clampCircleCapacity(15)).toBe(15);
    expect(canRegisterNewMember(9, 10)).toBe(true);
    expect(canRegisterNewMember(10, 10)).toBe(false);
    expect(normalizeUsername('  Alice.27 ')).toBe('alice.27');
    expect(isValidUsername('alice.27')).toBe(true);
    expect(isValidUsername('a')).toBe(false);
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('123456')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12ab')).toBe(false);
    expect(getUserStorageKey('local')).toBe('life_os_xr_state_v2');
    expect(getUserStorageKey('alice')).toBe('life_os_xr_user_alice_v2');
  });

  it('evaluates custom alarms, snooze/dismiss, and meal breaks', () => {
    // 2026-12-28T13:30:00+05:30 is Monday (day=1) in Asia/Kolkata
    const mondayAfternoon = new Date('2026-12-28T13:30:00+05:30');
    const alarms = [
      { id: 'a1', label: 'Morning Yoga', time: '07:00', days: [1, 3, 5], sound: 'temple_bells', enabled: true },
      { id: 'a2', label: 'Sunday Only', time: '08:00', days: [0], sound: 'sunrise_melody', enabled: true },
      { id: 'a3', label: 'Already Done', time: '06:00', days: [], sound: 'calm_ceg', enabled: true, lastTriggeredDate: '2026-12-28' },
    ];
    const due = evaluateCustomAlarms(alarms, mondayAfternoon, 'Asia/Kolkata');
    expect(due.map((a) => a.customAlarmId)).toEqual(['a1']);

    const next = getNextAlarmTrigger(due, { [due[0].id]: mondayAfternoon.getTime() + 60_000 }, new Set(), mondayAfternoon.getTime());
    expect(next).toBeNull();

    const meals = evaluateMealBreaks(
      { lunchLogged: false, teaLogged: false, dinnerLogged: false },
      { lunchEnabled: true, lunchTime: '13:00', teaEnabled: true, teaTime: '16:30', dinnerEnabled: true, dinnerTime: '20:00' },
      true,
      mondayAfternoon,
      'Asia/Kolkata',
    );
    expect(meals.map((m) => m.kind)).toEqual(['lunch']);
  });

  it('computes personal weekly recap and validates backup JSON safely', () => {
    expect(getMoodScore('peak_great')).toBe(6);
    expect(getMoodScore('rough')).toBe(1);
    const now = new Date('2026-12-28T12:00:00+05:30');
    expect(getWeekDates(now, 'Asia/Kolkata')).toHaveLength(7);

    const recap = computePersonalWeeklyRecap(
      {
        tasks: [{ completed: true, dueDate: '2026-12-28' }, { completed: false, dueDate: '2026-12-28' }],
        habits: [{ completedDates: ['2026-12-27', '2026-12-28'] }],
        focusSessions: [{ endedAt: '2026-12-28T10:00:00+05:30', durationMinutes: 25 }],
        moods: [{ date: '2026-12-28', level: 'great' }],
        healthLogs: [{ date: '2026-12-28', waterGlasses: 8, lunchLogged: true }],
        eveningWrapUps: [{ date: '2026-12-28' }],
        prefs: { waterReminder: { targetGlasses: 8 } },
      },
      now,
      'Asia/Kolkata',
    );
    expect(recap.completedTasks).toBe(1);
    expect(recap.openTasks).toBe(1);
    expect(recap.habitCompletions).toBe(2);
    expect(recap.focusMinutes).toBe(25);
    expect(recap.avgMoodScore).toBe(5);
    expect(recap.waterGoalDays).toBe(1);
    expect(recap.mealsLoggedCount).toBe(1);
    expect(recap.wrapUpDays).toBe(1);

    expect(validateBackupJson('').ok).toBe(false);
    expect(validateBackupJson('{"__proto__":{},"tasks":[]}').ok).toBe(false);
    expect(validateBackupJson(JSON.stringify({ tasks: new Array(5001).fill({}) })).ok).toBe(false);
    const okBackup = validateBackupJson(JSON.stringify({ tasks: [{ id: '1' }], habits: [] }));
    expect(okBackup.ok).toBe(true);
    expect(okBackup.summary.tasks).toBe(1);
  });

  it('enforces Morning Brief locks, Google default-off sources, and 3-4 card cap', () => {
    expect(isLanguageEnabled('en')).toBe(true);
    expect(isLanguageEnabled('te')).toBe(false);
    expect(isLanguageEnabled('hi')).toBe(false);
    expect(MORNING_BRIEF_LANGUAGES.find((l) => l.id === 'te')?.active).toBe(false);

    const sources = sanitizeMorningBriefSources();
    expect(sources.localTasks).toBe(true);
    expect(sources.googleCalendar).toBe(false);
    expect(sources.googleTasks).toBe(false);

    const cards = normalizeMorningBriefCards([{}, {}, {}, {}, {}], '2026-12-28');
    expect(cards).toHaveLength(MORNING_BRIEF_MAX_CARDS);

    const preview = buildLocalPreviewBrief('2026-12-28', 2, 1, 'Launch');
    expect(preview).toHaveLength(3);
    expect(buildMorningBriefPrompt({ tuneNote: 'Focus on health' })).toContain('Focus on health');
  });

  it('exposes 6 alarm songs, 8 focus/yoga soundscapes, and OS-aware install tips', () => {
    expect(ALARM_SOUNDS).toHaveLength(6);
    expect(isValidAlarmSoundId('temple_bells')).toBe(true);
    expect(isValidAlarmSoundId('unknown')).toBe(false);
    expect(getAlarmSoundMeta('sunrise_melody').title).toBe('Morning Sunrise Song');

    expect(SOUNDSCAPE_PRESETS).toHaveLength(8);
    expect(SOUNDSCAPE_PRESETS.filter((p) => p.group === 'yoga')).toHaveLength(4);
    expect(SOUNDSCAPE_PRESETS.filter((p) => p.group === 'focus')).toHaveLength(4);

    expect(detectInstallTip('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)').platform).toBe('ios');
    expect(detectInstallTip('Mozilla/5.0 (Linux; Android 14)').platform).toBe('android');
    expect(detectInstallTip('Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/605.1.15 Safari/605.1.15').platform).toBe('mac-safari');
    expect(detectInstallTip('Mozilla/5.0 (Windows NT 10.0) Chrome/130.0.0.0').platform).toBe('desktop');
  });
});
