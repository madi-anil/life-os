import { describe, expect, it } from 'vitest';
import {
  computeCardUtilization,
  computeEmiScheduleMetrics,
  computeSavingsGoalProgress,
  creditCardCreateSchema,
  detectSubscriptionCandidates,
  loanEmiCreateSchema,
  savingsGoalCreateSchema,
} from '@life-os/shared';

describe('Money 2.0 M5-plan pure helpers & schemas', () => {
  it('classifies credit card utilization bands cleanly (<=30 healthy, 30-70 watch, >70 high)', () => {
    expect(computeCardUtilization(15000, 100000)).toEqual({
      utilizationPct: 15,
      status: 'healthy',
    });
    expect(computeCardUtilization(45000, 100000)).toEqual({
      utilizationPct: 45,
      status: 'watch',
    });
    expect(computeCardUtilization(75000, 100000)).toEqual({
      utilizationPct: 75,
      status: 'high',
    });
    expect(computeCardUtilization(1000, 0)).toEqual({
      utilizationPct: 0,
      status: 'healthy',
    });
  });

  it('computes reducing-balance EMI schedule, 0% rate loans, and extra prepayment savings', () => {
    const standard = computeEmiScheduleMetrics({
      principal: 500000,
      annualRatePct: 10,
      tenureMonths: 60,
      paidMonths: 12,
      emiAmount: 10623.52,
      extraPrepayment: 50000,
    });
    expect(standard.paidMonths).toBe(12);
    expect(standard.remainingMonths).toBe(48);
    expect(standard.progressPct).toBe(20);
    expect(standard.remainingPrincipal).toBeGreaterThan(400000);
    expect(standard.remainingPrincipal).toBeLessThan(430000);
    expect(standard.interestSaved).toBeGreaterThan(10000);
    expect(standard.monthsSaved).toBeGreaterThanOrEqual(5);

    const zeroRate = computeEmiScheduleMetrics({
      principal: 12000,
      annualRatePct: 0,
      tenureMonths: 12,
      paidMonths: 4,
      emiAmount: 1000,
    });
    expect(zeroRate.remainingPrincipal).toBe(8000);
    expect(zeroRate.remainingInterest).toBe(0);
    expect(zeroRate.remainingMonths).toBe(8);
  });

  it('computes savings goal progress, months to goal, and required monthly savings', () => {
    const inProgress = computeSavingsGoalProgress({
      targetAmount: 100000,
      currentAmount: 40000,
      monthlyContribution: 15000,
      targetDate: '2027-07-01',
      todayISO: '2027-01-01',
    });
    expect(inProgress.remainingAmount).toBe(60000);
    expect(inProgress.progressPct).toBe(40);
    expect(inProgress.monthsToGoal).toBe(4);
    expect(inProgress.requiredMonthlyForTargetDate).toBe(10000);

    const achieved = computeSavingsGoalProgress({
      targetAmount: 50000,
      currentAmount: 55000,
      monthlyContribution: 5000,
      targetDate: '2027-12-01',
      todayISO: '2027-01-01',
    });
    expect(achieved.remainingAmount).toBe(0);
    expect(achieved.progressPct).toBe(100);
    expect(achieved.monthsToGoal).toBe(0);
    expect(achieved.requiredMonthlyForTargetDate).toBe(0);
  });

  it('detects recurring subscriptions within +/-5% amount & ~28-31d cadence and excludes tracked bills', () => {
    const expenses = [
      {
        title: 'Netflix',
        merchant: 'Netflix',
        amount: 649,
        category: 'Bills',
        entry_type: 'expense',
        spent_on: '2026-10-10',
      },
      {
        title: 'Netflix',
        merchant: 'Netflix',
        amount: 649,
        category: 'Bills',
        entry_type: 'expense',
        spent_on: '2026-11-10',
      },
      {
        title: 'Netflix',
        merchant: 'Netflix',
        amount: 655,
        category: 'Bills',
        entry_type: 'expense',
        spent_on: '2026-12-10',
      },
      {
        title: 'Broadband',
        merchant: 'ACT Fibernet',
        amount: 999,
        category: 'Bills',
        entry_type: 'expense',
        spent_on: '2026-11-05',
      },
      {
        title: 'Broadband',
        merchant: 'ACT Fibernet',
        amount: 999,
        category: 'Bills',
        entry_type: 'expense',
        spent_on: '2026-12-05',
      },
      {
        title: 'Swiggy',
        merchant: 'Swiggy',
        amount: 300,
        category: 'Food',
        entry_type: 'expense',
        spent_on: '2026-11-01',
      },
      {
        title: 'Swiggy',
        merchant: 'Swiggy',
        amount: 520,
        category: 'Food',
        entry_type: 'expense',
        spent_on: '2026-12-01',
      },
      {
        title: 'Salary',
        merchant: 'Employer',
        amount: 80000,
        category: 'Other',
        entry_type: 'income',
        spent_on: '2026-11-01',
      },
      {
        title: 'Salary',
        merchant: 'Employer',
        amount: 80000,
        category: 'Other',
        entry_type: 'income',
        spent_on: '2026-12-01',
      },
    ];

    const candidates = detectSubscriptionCandidates(expenses, ['Broadband']);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].title).toBe('Netflix');
    expect(candidates[0].occurrences).toBe(3);
    expect(candidates[0].averageAmount).toBe(651);
    expect(candidates[0].annualizedCost).toBe(7812);
    expect(candidates[0].suggestedDueDay).toBe(10);
  });

  it('validates credit card, loan EMI, and savings goal schemas strictly', () => {
    expect(
      creditCardCreateSchema.safeParse({
        name: 'HDFC Millennia',
        last4: '12ab',
        credit_limit: 100000,
        due_day: 15,
      }).success,
    ).toBe(false);

    expect(
      creditCardCreateSchema.safeParse({
        name: 'HDFC Millennia',
        last4: '4321',
        credit_limit: 100000,
        current_balance: 24000,
        due_day: 15,
      }).success,
    ).toBe(true);

    expect(
      loanEmiCreateSchema.safeParse({
        title: 'Car Loan',
        principal: 400000,
        annual_rate_pct: 9.5,
        tenure_months: 36,
        paid_months: 40,
        emi_amount: 12800,
      }).success,
    ).toBe(false);

    expect(
      savingsGoalCreateSchema.safeParse({
        title: 'Emergency Fund',
        target_amount: -5000,
      }).success,
    ).toBe(false);
  });
});
