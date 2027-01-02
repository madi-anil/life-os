import { describe, expect, it } from 'vitest';
import {
  AI_CHAT_MODEL_IDS,
  AI_DEFAULT_CHAT_MODEL,
  buildAutoWeekMeals,
  buildShoppingListFromMeals,
  computePlannerDayScore,
  computePostingStreak,
  computeWheelAverage,
  countIronBoostMeals,
  isPaidAiModel,
  parseBrainDumpLine,
  resolveAllowedDocMime,
} from '@life-os/shared';

describe('aiChatDocs helpers', () => {
  it('sets gemini-helium as default and marks Neon/Carbon as paid', () => {
    expect(AI_DEFAULT_CHAT_MODEL).toBe('gemini-helium');
    expect(AI_CHAT_MODEL_IDS).toEqual([
      'gemini-helium',
      'gemini-3.5-flash-lite',
      'gemini-4-neon',
      'gemini-4-carbon',
    ]);
    expect(isPaidAiModel('gemini-helium')).toBe(false);
    expect(isPaidAiModel('gemini-3.5-flash-lite')).toBe(false);
    expect(isPaidAiModel('gemini-4-neon')).toBe(true);
    expect(isPaidAiModel('gemini-4-carbon')).toBe(true);
  });

  it('validates allowed document extensions and MIME types', () => {
    expect(resolveAllowedDocMime('report.pdf', '').mimeType).toBe('application/pdf');
    expect(resolveAllowedDocMime('notes.docx', '').ok).toBe(true);
    expect(resolveAllowedDocMime('budget.xlsx', '').ok).toBe(true);
    expect(resolveAllowedDocMime('slides.pptx', '').ok).toBe(true);
    expect(resolveAllowedDocMime('malware.exe', 'application/x-msdownload').ok).toBe(false);
  });
});

describe('planner2027 pure logic', () => {
  it('parses recurring, dated, tomorrow, and undated brain-dump lines', () => {
    const rec = parseBrainDumpLine('gym every mon wed fri 7am', { todayDayIndex: 0 });
    expect(rec.destination).toBe('block');
    expect(rec.isRecurring).toBe(true);
    expect(rec.dayIndices).toEqual([0, 2, 4]);
    expect(rec.startMin).toBe(420);
    expect(rec.areaKey).toBe('body');

    const tmr = parseBrainDumpLine('dentist tomorrow 9:30am', { todayDayIndex: 1 });
    expect(tmr.destination).toBe('block');
    expect(tmr.dayIndices).toEqual([2]);
    expect(tmr.startMin).toBe(570);

    const undated = parseBrainDumpLine('buy flowers', { todayDayIndex: 0 });
    expect(undated.destination).toBe('undated');
    expect(undated.title).toBe('buy flowers');
  });

  it('computes Year-in-Pixels 7-habit daily score accurately', () => {
    expect(
      computePlannerDayScore({
        waterCount: 6,
        sleepHours: 7.5,
        steps: 8000,
        readingPages: 12,
        supplements: { iron: true },
        calmHabits: { nophone: true, journal: true },
      }),
    ).toBe(7);

    expect(computePlannerDayScore({ waterCount: 2, sleepHours: 5, steps: 2000 })).toBe(0);
  });

  it('computes life wheel average safely', () => {
    expect(
      computeWheelAverage({
        hop: 8,
        content: 6,
        mba: 7,
        body: 9,
        mind: 5,
        money: 7,
        love: 8,
        travel: 6,
      }),
    ).toBe(7);
    expect(computeWheelAverage({})).toBe(0);
  });

  it('filters meals by diet, builds shopping list, and counts iron boost meals', () => {
    const weekDates = ['2027-01-04', '2027-01-05'];
    const meals = buildAutoWeekMeals(weekDates, 'veg');
    expect(meals.length).toBe(8);
    expect(meals.some((m) => /chicken|fish|egg/i.test(m.label))).toBe(false);
    expect(countIronBoostMeals(meals)).toBeGreaterThan(0);
    const list = buildShoppingListFromMeals(meals);
    expect(list.length).toBeGreaterThan(0);
  });

  it('computes consecutive posting streaks allowing today to be unlogged yet', () => {
    const streak = computePostingStreak(
      ['2027-01-04', '2027-01-03', '2027-01-02', '2026-12-31'],
      '2027-01-05',
    );
    expect(streak).toBe(3);
    expect(computePostingStreak(['2027-01-05'], '2027-01-05')).toBe(1);
    expect(computePostingStreak(['2027-01-01'], '2027-01-05')).toBe(0);
  });
});
