import { describe, expect, it } from 'vitest';
import { computeMoneyPace } from '@life-os/shared';

describe('shared/moneyPace computeMoneyPace', () => {
  it('computes mid-month dailySafeToSpend, projectedMonthEndBurn, netCashflow, and rollover effectiveFlexBudget', () => {
    const pace = computeMoneyPace({
      month: '2026-12',
      today: '2026-12-16',
      totalSpent: 8000,
      flexSpent: 4000,
      flexBudget: 10000,
      totalBudget: 25000,
      incomeTotal: 50000,
      weeklySpent: 1200,
      weeklyCap: 3000,
      rolloverCarryIn: 2000,
    });

    expect(pace).toEqual({
      month: '2026-12',
      daysInMonth: 31,
      elapsedDays: 16,
      remainingDaysIST: 16,
      effectiveFlexBudget: 12000,
      rolloverCarryIn: 2000,
      dailySafeToSpend: 500,
      projectedMonthEndBurn: 15500,
      netCashflow: 42000,
      weeklyLeak: {
        weeklySpent: 1200,
        weeklyCap: 3000,
        remaining: 1800,
        over: false,
      },
    });
  });

  it('flags weeklyLeak.over when weeklySpent exceeds weeklyCap and stays false at or below cap', () => {
    const overPace = computeMoneyPace({
      month: '2026-12',
      today: '2026-12-15',
      weeklySpent: 3450.75,
      weeklyCap: 3000,
    });
    expect(overPace.weeklyLeak).toEqual({
      weeklySpent: 3450.75,
      weeklyCap: 3000,
      remaining: -450.75,
      over: true,
    });

    const exactPace = computeMoneyPace({
      month: '2026-12',
      today: '2026-12-15',
      weeklySpent: 3000,
      weeklyCap: 3000,
    });
    expect(exactPace.weeklyLeak).toEqual({
      weeklySpent: 3000,
      weeklyCap: 3000,
      remaining: 0,
      over: false,
    });

    const uncappedPace = computeMoneyPace({
      month: '2026-12',
      today: '2026-12-15',
      weeklySpent: 500,
      weeklyCap: 0,
    });
    expect(uncappedPace.weeklyLeak).toEqual({
      weeklySpent: 500,
      weeklyCap: 0,
      remaining: -500,
      over: false,
    });
  });

  it('handles past-month and future-month pacing windows', () => {
    const past = computeMoneyPace({
      month: '2026-11',
      today: '2026-12-15',
      totalSpent: 9000,
      flexSpent: 6000,
      flexBudget: 10000,
      incomeTotal: 7500,
    });
    expect(past).toMatchObject({
      month: '2026-11',
      daysInMonth: 30,
      elapsedDays: 30,
      remainingDaysIST: 1,
      dailySafeToSpend: 4000,
      projectedMonthEndBurn: 9000,
      netCashflow: -1500,
    });

    const future = computeMoneyPace({
      month: '2027-01',
      today: '2026-12-15',
      totalSpent: 500,
      flexSpent: 500,
      flexBudget: 16000,
      incomeTotal: 0,
    });
    expect(future).toMatchObject({
      month: '2027-01',
      daysInMonth: 31,
      elapsedDays: 0,
      remainingDaysIST: 31,
      dailySafeToSpend: 500,
      projectedMonthEndBurn: 500,
      netCashflow: -500,
    });
  });

  it('clamps zero and negative remaining pool to 0 for dailySafeToSpend', () => {
    const zeroRemaining = computeMoneyPace({
      month: '2026-12',
      today: '2026-12-20',
      flexSpent: 5000,
      flexBudget: 5000,
    });
    expect(zeroRemaining.dailySafeToSpend).toBe(0);

    const overspent = computeMoneyPace({
      month: '2026-12',
      today: '2026-12-20',
      totalSpent: 12000,
      flexSpent: 8500,
      flexBudget: 5000,
      rolloverCarryIn: 1000,
    });
    expect(overspent.effectiveFlexBudget).toBe(6000);
    expect(overspent.dailySafeToSpend).toBe(0);
  });

  it('falls back to totalBudget when effectiveFlexBudget is non-positive and totalBudget is set', () => {
    const pace = computeMoneyPace({
      month: '2026-12',
      today: '2026-12-22',
      totalSpent: 5000,
      flexSpent: 0,
      flexBudget: 0,
      totalBudget: 15000,
    });
    expect(pace.remainingDaysIST).toBe(10);
    expect(pace.dailySafeToSpend).toBe(1000);
  });
});
