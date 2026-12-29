import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TRACKER_CONFIG,
  computeHabitRatio,
  computeMonthScore,
  computeWeekScore,
  computeYearScore,
  getMonthWeekBlocks,
  getTrackerGrade,
  normalizeTrackerConfig,
  trackerConfigUpdateSchema,
  trackerTickSchema,
} from '@life-os/shared';

function setHabitTicks(entries, dateISO, areaKey, habitKey) {
  if (!entries[dateISO]) entries[dateISO] = {};
  if (!entries[dateISO][areaKey]) entries[dateISO][areaKey] = {};
  entries[dateISO][areaKey][habitKey] = true;
}

describe('Stage 2 — 2027 Weighted Habit Scorecard (Year Tracker)', () => {
  it('computes fixed calendar week blocks for Jan, Feb, and Apr 2027', () => {
    const jan = getMonthWeekBlocks(2027, 1);
    expect(jan).toHaveLength(5);
    expect(jan[0]).toMatchObject({ weekIndex: 1, startDay: 1, endDay: 7, dayCount: 7, scaleFactor: 1 });
    expect(jan[4]).toMatchObject({ weekIndex: 5, startDay: 29, endDay: 31, dayCount: 3 });
    expect(jan[4].scaleFactor).toBeCloseTo(3 / 7, 10);

    const feb = getMonthWeekBlocks(2027, 2);
    expect(feb).toHaveLength(4);
    expect(feb[3]).toMatchObject({ weekIndex: 4, startDay: 22, endDay: 28, dayCount: 7, scaleFactor: 1 });

    const apr = getMonthWeekBlocks(2027, 4);
    expect(apr).toHaveLength(5);
    expect(apr[4]).toMatchObject({ weekIndex: 5, startDay: 29, endDay: 30, dayCount: 2 });
    expect(apr[4].scaleFactor).toBeCloseTo(2 / 7, 10);
  });

  it('has DEFAULT_TRACKER_CONFIG weights summing to 1.0 (0.20 + 0.20 + 0.50 + 0.10)', () => {
    expect(DEFAULT_TRACKER_CONFIG.mind.weight).toBe(0.2);
    expect(DEFAULT_TRACKER_CONFIG.body.weight).toBe(0.2);
    expect(DEFAULT_TRACKER_CONFIG.career.weight).toBe(0.5);
    expect(DEFAULT_TRACKER_CONFIG.ai.weight).toBe(0.1);

    const sum = Object.values(DEFAULT_TRACKER_CONFIG).reduce((acc, area) => acc + area.weight, 0);
    expect(sum).toBeCloseTo(1.0, 10);
  });

  it('caps mind and ai at 100% while allowing body and career to exceed 100%', () => {
    expect(DEFAULT_TRACKER_CONFIG.mind.capped).toBe(true);
    expect(DEFAULT_TRACKER_CONFIG.ai.capped).toBe(true);
    expect(DEFAULT_TRACKER_CONFIG.body.capped).toBe(false);
    expect(DEFAULT_TRACKER_CONFIG.career.capped).toBe(false);

    expect(computeHabitRatio(7, 3, true)).toBe(1);
    expect(computeHabitRatio(7, 3, false)).toBeCloseTo(7 / 3, 10);

    // Override mind weekly targets down to 3 so 7 ticks would exceed 200% if uncapped
    const customConfig = normalizeTrackerConfig({
      mind: {
        habits: [
          { key: 'walk', weeklyTarget: 3 },
          { key: 'attention', weeklyTarget: 3 },
          { key: 'reading', weeklyTarget: 3 },
        ],
      },
    });

    const entries = {};
    for (let day = 1; day <= 7; day += 1) {
      const dateISO = `2027-01-0${day}`;
      setHabitTicks(entries, dateISO, 'mind', 'walk');
      setHabitTicks(entries, dateISO, 'mind', 'attention');
      setHabitTicks(entries, dateISO, 'mind', 'reading');
      setHabitTicks(entries, dateISO, 'body', 'fitness');
      setHabitTicks(entries, dateISO, 'body', 'sleep');
      setHabitTicks(entries, dateISO, 'body', 'food');
      setHabitTicks(entries, dateISO, 'career', 'depth');
      setHabitTicks(entries, dateISO, 'career', 'breadth');
    }
    setHabitTicks(entries, '2027-01-01', 'ai', 'ai_tool');
    setHabitTicks(entries, '2027-01-02', 'ai', 'ai_tool');

    const week1 = computeWeekScore({
      year: 2027,
      month: 1,
      weekBlock: getMonthWeekBlocks(2027, 1)[0],
      entriesByDate: entries,
      config: customConfig,
      todayISO: '2027-01-10',
    });

    // Mind is capped at 100% (TARGET ACHIEVED)
    expect(week1.areas.mind.pct).toBe(100);
    expect(week1.areas.mind.grade.label).toBe('TARGET ACHIEVED');

    // Body: (7/3 + 7/5 + 7/5) / 3 = (2.333 + 1.4 + 1.4) / 3 ~= 171% -> SUPERHUMAN
    expect(week1.areas.body.pct).toBe(171);
    expect(week1.areas.body.grade.label).toBe('SUPERHUMAN');

    // Career: (7/5 + 7/2) / 2 = (1.4 + 3.5) / 2 = 245% -> SUPERHUMAN
    expect(week1.areas.career.pct).toBe(245);
    expect(week1.areas.career.grade.label).toBe('SUPERHUMAN');

    // AI monthly score capped at 100% even with 2 ticks against monthlyTarget 1
    const jan = computeMonthScore({
      year: 2027,
      month: 1,
      entriesByDate: entries,
      config: customConfig,
      todayISO: '2027-01-31',
    });
    expect(jan.areas.ai.pct).toBe(100);
    expect(jan.areas.ai.grade.label).toBe('TARGET ACHIEVED');

    // Moderate body overachievement gives OVERACHIEVER (101..149)
    const moderateEntries = {};
    for (let day = 1; day <= 4; day += 1) {
      setHabitTicks(moderateEntries, `2027-01-0${day}`, 'body', 'fitness');
    }
    for (let day = 1; day <= 5; day += 1) {
      setHabitTicks(moderateEntries, `2027-01-0${day}`, 'body', 'sleep');
      setHabitTicks(moderateEntries, `2027-01-0${day}`, 'body', 'food');
    }
    const modWeek = computeWeekScore({
      year: 2027,
      month: 1,
      weekBlock: getMonthWeekBlocks(2027, 1)[0],
      entriesByDate: moderateEntries,
      config: DEFAULT_TRACKER_CONFIG,
      todayISO: '2027-01-10',
    });
    // Body: (4/3 + 5/5 + 5/5) / 3 = 111% -> OVERACHIEVER
    expect(modWeek.areas.body.pct).toBe(111);
    expect(modWeek.areas.body.grade.label).toBe('OVERACHIEVER');
  });

  it('returns all exact grade labels and rounding boundaries', () => {
    expect(getTrackerGrade({ pct: 150 }).label).toBe('SUPERHUMAN');
    expect(getTrackerGrade({ pct: 101 }).label).toBe('OVERACHIEVER');
    expect(getTrackerGrade({ pct: 100.5 }).label).toBe('OVERACHIEVER');
    expect(getTrackerGrade({ pct: 100.4 }).label).toBe('TARGET ACHIEVED');
    expect(getTrackerGrade({ pct: 100 }).label).toBe('TARGET ACHIEVED');
    expect(getTrackerGrade({ pct: 75 }).label).toBe('STRONG');
    expect(getTrackerGrade({ pct: 50, expectedRatio: 1 }).label).toBe('ON TRACK');
    expect(getTrackerGrade({ pct: 49, isOverall: true, expectedRatio: 1 }).label).toBe(
      'YOU NEED TO WORK HARD',
    );
    expect(getTrackerGrade({ pct: 49, isOverall: false, expectedRatio: 1 }).label).toBe(
      'YOU NEED TO WORK ON THIS',
    );
    expect(
      getTrackerGrade({ pct: 0, scope: 'week', hasStarted: false, hasEnded: false }).label,
    ).toBe('NOT STARTED');
    expect(
      getTrackerGrade({ pct: 0, scope: 'week', hasStarted: true, hasEnded: true, totalTicks: 0 })
        .label,
    ).toBe('YOU MISSED THE WEEK');
  });

  it('computes Daily Pulse 5+ green days, streaks, and empty month 0% cleanly', () => {
    const emptyFeb = computeMonthScore({
      year: 2027,
      month: 2,
      entriesByDate: {},
      config: DEFAULT_TRACKER_CONFIG,
      todayISO: '2027-02-15',
    });
    expect(emptyFeb.daysInMonth).toBe(28);
    expect(emptyFeb.totalTicks).toBe(0);
    expect(emptyFeb.overallPct).toBe(0);
    expect(emptyFeb.longestGreenStreak).toBe(0);
    expect(emptyFeb.currentGreenStreak).toBe(0);
    expect(emptyFeb.areas.mind.pct).toBe(0);
    expect(emptyFeb.areas.body.pct).toBe(0);
    expect(emptyFeb.areas.career.pct).toBe(0);
    expect(emptyFeb.areas.ai.pct).toBe(0);

    const entries = {};
    const addFiveHabits = (dateISO) => {
      setHabitTicks(entries, dateISO, 'mind', 'walk');
      setHabitTicks(entries, dateISO, 'mind', 'attention');
      setHabitTicks(entries, dateISO, 'body', 'fitness');
      setHabitTicks(entries, dateISO, 'body', 'sleep');
      setHabitTicks(entries, dateISO, 'career', 'depth');
    };

    // Days 1-3: green (3-day streak)
    addFiveHabits('2027-02-01');
    addFiveHabits('2027-02-02');
    addFiveHabits('2027-02-03');

    // Day 4: 4 core habits + 1 AI habit => NOT green (AI excluded from daily pulse)
    setHabitTicks(entries, '2027-02-04', 'mind', 'walk');
    setHabitTicks(entries, '2027-02-04', 'mind', 'attention');
    setHabitTicks(entries, '2027-02-04', 'body', 'fitness');
    setHabitTicks(entries, '2027-02-04', 'body', 'sleep');
    setHabitTicks(entries, '2027-02-04', 'ai', 'ai_tool');

    // Days 5-6: green (2-day current streak at todayISO = 2027-02-06)
    addFiveHabits('2027-02-05');
    addFiveHabits('2027-02-06');

    const feb = computeMonthScore({
      year: 2027,
      month: 2,
      entriesByDate: entries,
      config: DEFAULT_TRACKER_CONFIG,
      todayISO: '2027-02-06',
    });

    expect(feb.dailyPulse[0]).toMatchObject({ day: 1, count: 5, isGreen: true });
    expect(feb.dailyPulse[3]).toMatchObject({ day: 4, count: 4, isGreen: false });
    expect(feb.longestGreenStreak).toBe(3);
    expect(feb.currentGreenStreak).toBe(2);
  });

  it('computes computeYearScore by averaging all 12 months', () => {
    const entries = {};
    // Give January a full AI tick (100% AI -> +10% overall in Jan)
    setHabitTicks(entries, '2027-01-05', 'ai', 'ai_tool');
    // Give March a full AI tick too (100% AI -> +10% overall in Mar)
    setHabitTicks(entries, '2027-03-10', 'ai', 'ai_tool');

    const yearScore = computeYearScore({
      year: 2027,
      entriesByDate: entries,
      config: DEFAULT_TRACKER_CONFIG,
      todayISO: '2027-12-31',
    });

    expect(yearScore.totalDays).toBe(365);
    expect(yearScore.months).toHaveLength(12);
    expect(yearScore.months[0].overallPct).toBe(10);
    expect(yearScore.months[1].overallPct).toBe(0);
    expect(yearScore.months[2].overallPct).toBe(10);

    const expectedOverallAvg = Math.round(
      yearScore.months.reduce((sum, m) => sum + m.overallPct, 0) / 12,
    );
    const expectedAiAvg = Math.round(
      yearScore.months.reduce((sum, m) => sum + m.areas.ai.pct, 0) / 12,
    );

    expect(yearScore.overallPct).toBe(expectedOverallAvg); // Math.round(20 / 12) = 2
    expect(yearScore.areaAverages.ai).toBe(expectedAiAvg); // Math.round(200 / 12) = 17
    expect(yearScore.areas.ai.pct).toBe(expectedAiAvg);
  });

  it('validates trackerTickSchema and trackerConfigUpdateSchema and rejects javascript: URLs', () => {
    // Tick schema
    expect(
      trackerTickSchema.parse({
        entry_date: '2027-01-01',
        area_key: 'mind',
        habit_key: 'walk',
        done: true,
      }),
    ).toEqual({
      entry_date: '2027-01-01',
      area_key: 'mind',
      habit_key: 'walk',
      done: true,
    });
    expect(
      trackerTickSchema.safeParse({
        entry_date: '2027-02-29',
        area_key: 'mind',
        habit_key: 'walk',
        done: true,
      }).success,
    ).toBe(false);
    expect(
      trackerTickSchema.safeParse({
        entry_date: '2027-01-01',
        area_key: 'spirit',
        habit_key: 'walk',
        done: true,
      }).success,
    ).toBe(false);
    expect(
      trackerTickSchema.safeParse({
        entry_date: '2027-01-01',
        area_key: 'mind',
        habit_key: 'Walk-Bad',
        done: true,
      }).success,
    ).toBe(false);

    // Config update schema
    expect(
      trackerConfigUpdateSchema.safeParse({
        mind: {
          habits: [
            {
              key: 'attention',
              label: 'Attention - Matiks',
              weeklyTarget: 7,
              url: 'https://example.com/matiks',
            },
          ],
        },
        ai: {
          habits: [
            {
              key: 'ai_tool',
              monthlyTarget: 2,
              url: '',
            },
          ],
        },
      }).success,
    ).toBe(true);

    expect(trackerConfigUpdateSchema.safeParse({}).success).toBe(false);
    expect(
      trackerConfigUpdateSchema.safeParse({
        mind: { habits: [{ key: 'walk', url: 'javascript:alert(1)' }] },
      }).success,
    ).toBe(false);
    expect(
      trackerConfigUpdateSchema.safeParse({
        mind: { habits: [{ key: 'walk', url: 'http://insecure.example.com' }] },
      }).success,
    ).toBe(false);
    expect(
      trackerConfigUpdateSchema.safeParse({
        ai: { habits: [{ key: 'ai_tool', url: 'data:text/html,<script>alert(1)</script>' }] },
      }).success,
    ).toBe(false);
    expect(
      trackerConfigUpdateSchema.safeParse({
        body: { habits: [{ key: 'fitness', weeklyTarget: 8 }] },
      }).success,
    ).toBe(false);
    expect(
      trackerConfigUpdateSchema.safeParse({
        ai: { habits: [{ key: 'ai_tool', monthlyTarget: 11 }] },
      }).success,
    ).toBe(false);

    // Defense-in-depth: normalizeTrackerConfig strips unsafe URLs
    const normalized = normalizeTrackerConfig({
      mind: { habits: [{ key: 'walk', url: 'javascript:alert(1)' }] },
    });
    expect(normalized.mind.habits[0].url).toBe('');
  });
});
