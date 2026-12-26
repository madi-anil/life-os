import { describe, expect, it } from 'vitest';
import {
  HABIT_STATUSES,
  ICK_EVENT_TYPES,
  ICK_TRIGGER_TAGS,
  MAX_FREEZES_PER_WEEK,
  MIN_HABIT_LOG_DATE,
  WALLPAPER_MODES,
  dayOfYear2027,
  habitCreateSchema,
  habitLogPutSchema,
  habitUpdateSchema,
  ickCreateSchema,
  ickEventCreateSchema,
  ickUpdateSchema,
  isoWeekBoundsInTz,
} from '@life-os/shared';
import { computeHabitStrength } from '../../src/services/habitStrength.js';

describe('Wave 2 habits, icks, and 2027 dot-grid unit checks', () => {
  it('computes exponential smoothing habit strength with gentle miss dip and penalty-free FROZEN', () => {
    // 2 DONE days from 0: day1 = 0.2 -> 20%, day2 = 0.36 -> 36%
    const twoDone = computeHabitStrength({
      logs: [
        { log_date: '2027-01-01', status: 'DONE' },
        { log_date: '2027-01-02', status: 'DONE' },
      ],
      startDate: '2027-01-01',
      todayStr: '2027-01-02',
    });
    expect(twoDone).toBe(36);

    // FROZEN on day3 preserves 0.36 -> 36%
    const withFreeze = computeHabitStrength({
      logs: [
        { log_date: '2027-01-01', status: 'DONE' },
        { log_date: '2027-01-02', status: 'DONE' },
        { log_date: '2027-01-03', status: 'FROZEN' },
      ],
      startDate: '2027-01-01',
      todayStr: '2027-01-03',
    });
    expect(withFreeze).toBe(36);

    // Missing day3 (< todayStr 2027-01-04) dips gently: 0.36 * 0.9 = 0.324 -> 32%;
    // todayStr (2027-01-04) missing incurs no penalty yet.
    const withMissAndTodayOpen = computeHabitStrength({
      logs: [
        { log_date: '2027-01-01', status: 'DONE' },
        { log_date: '2027-01-02', status: 'DONE' },
      ],
      startDate: '2027-01-01',
      todayStr: '2027-01-04',
    });
    expect(withMissAndTodayOpen).toBe(32);

    // Clamped 0..100 integer even with many DONE days
    const capped = computeHabitStrength({
      logs: Array.from({ length: 60 }, (_, i) => ({
        log_date: `2027-01-${String((i % 28) + 1).padStart(2, '0')}`,
        status: 'DONE',
      })),
      startDate: '2027-01-01',
      todayStr: '2027-01-28',
    });
    expect(capped).toBeLessThanOrEqual(100);
    expect(capped).toBeGreaterThanOrEqual(99);
  });

  it('computes IST ISO week bounds (Mon-Sun) across Sunday 23:59 vs Monday 00:00', () => {
    const sunNightIst = new Date('2027-01-03T18:29:59Z'); // Sun 2027-01-03 23:59:59 IST
    const monMidnightIst = new Date('2027-01-03T18:30:00Z'); // Mon 2027-01-04 00:00:00 IST

    expect(isoWeekBoundsInTz(sunNightIst, 'Asia/Kolkata')).toEqual({
      weekStart: '2026-12-28',
      weekEnd: '2027-01-03',
    });
    expect(isoWeekBoundsInTz(monMidnightIst, 'Asia/Kolkata')).toEqual({
      weekStart: '2027-01-04',
      weekEnd: '2027-01-10',
    });
    expect(isoWeekBoundsInTz('2027-03-10', 'Asia/Kolkata')).toEqual({
      weekStart: '2027-03-08',
      weekEnd: '2027-03-14',
    });
  });

  it('computes 2027 day-of-year boundaries accurately in Asia/Kolkata', () => {
    expect(dayOfYear2027('2027-01-01', 'Asia/Kolkata')).toEqual({
      year: 2027,
      totalDays: 365,
      todayStr: '2027-01-01',
      dayIndex: 1,
      elapsedCount: 0,
    });
    expect(dayOfYear2027('2027-12-31', 'Asia/Kolkata')).toEqual({
      year: 2027,
      totalDays: 365,
      todayStr: '2027-12-31',
      dayIndex: 365,
      elapsedCount: 364,
    });
    expect(dayOfYear2027('2026-12-31', 'Asia/Kolkata')).toEqual({
      year: 2027,
      totalDays: 365,
      todayStr: '2026-12-31',
      dayIndex: null,
      elapsedCount: 0,
    });
    expect(dayOfYear2027('2028-01-01', 'Asia/Kolkata')).toEqual({
      year: 2027,
      totalDays: 365,
      todayStr: '2028-01-01',
      dayIndex: null,
      elapsedCount: 365,
    });
    // 2026-12-31T18:30:00Z is already 2027-01-01 00:00 IST
    expect(dayOfYear2027(new Date('2026-12-31T18:30:00Z'), 'Asia/Kolkata')).toMatchObject({
      todayStr: '2027-01-01',
      dayIndex: 1,
      elapsedCount: 0,
    });
  });

  it('validates Wave 2 constants and schemas', () => {
    expect(HABIT_STATUSES).toEqual(['DONE', 'FROZEN']);
    expect(MAX_FREEZES_PER_WEEK).toBe(1);
    expect(MIN_HABIT_LOG_DATE).toBe('2025-01-01');
    expect(ICK_EVENT_TYPES).toEqual(['PLEDGE', 'SLIP']);
    expect(ICK_TRIGGER_TAGS).toEqual(['Bored', 'Stressed', 'Late Night', 'Social', 'Tired']);
    expect(WALLPAPER_MODES).toEqual(['collage', 'dots', 'hybrid']);

    expect(habitCreateSchema.parse({ title: '  Walk  ' })).toEqual({
      title: 'Walk',
      target_per_week: 5,
    });
    expect(habitCreateSchema.safeParse({ title: 'Walk', target_per_week: 8 }).success).toBe(false);
    expect(habitUpdateSchema.safeParse({}).success).toBe(false);
    expect(habitLogPutSchema.parse({ status: null })).toEqual({ status: null });
    expect(habitLogPutSchema.safeParse({ status: 'SKIP' }).success).toBe(false);

    const ick = ickCreateSchema.parse({
      title: 'Food delivery',
      counter_goal: 'Cook dinner',
      reason_why: 'Save money & eat better',
      cost_inr: '250.50',
      minutes_saved: 30,
    });
    expect(ick.cost_inr).toBe(250.5);
    expect(ick.minutes_saved).toBe(30);
    expect(
      ickCreateSchema.safeParse({ title: 'A', counter_goal: 'B', cost_inr: '1e2' }).success,
    ).toBe(false);
    expect(
      ickCreateSchema.safeParse({ title: 'A', counter_goal: 'B', minutes_saved: '' }).success,
    ).toBe(false);
    expect(ickUpdateSchema.safeParse({}).success).toBe(false);

    expect(
      ickEventCreateSchema.parse({ event_type: 'PLEDGE', trigger_tag: 'Bored' }).trigger_tag,
    ).toBeNull();
    expect(
      ickEventCreateSchema.parse({ event_type: 'SLIP', trigger_tag: 'Late Night' }).trigger_tag,
    ).toBe('Late Night');
    expect(
      ickEventCreateSchema.safeParse({ event_type: 'SLIP', trigger_tag: 'Unknown' }).success,
    ).toBe(false);
  });
});
