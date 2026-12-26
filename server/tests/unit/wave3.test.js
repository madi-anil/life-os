import { describe, expect, it } from 'vitest';
import {
  BUDGET_BUCKETS,
  budgetItemSchema,
  circleSharePutSchema,
  isRecurringBillPaidForCycle,
  nextDueDateInTz,
  recurringBillCreateSchema,
  recurringBillUpdateSchema,
} from '@life-os/shared';

describe('Wave 3 shared helpers and schemas', () => {
  describe('nextDueDateInTz', () => {
    it('returns daysUntil=0 on the exact due day in the same month', () => {
      expect(nextDueDateInTz(15, '2027-05-15')).toEqual({
        dueDate: '2027-05-15',
        daysUntil: 0,
      });
    });

    it('identifies bills within the 3-day upcoming window', () => {
      expect(nextDueDateInTz(18, '2027-05-15')).toEqual({
        dueDate: '2027-05-18',
        daysUntil: 3,
      });
      expect(nextDueDateInTz(19, '2027-05-15')).toEqual({
        dueDate: '2027-05-19',
        daysUntil: 4,
      });
    });

    it('clamps due_day=31 to month-end in Feb (28/29) and Apr (30)', () => {
      expect(nextDueDateInTz(31, '2027-02-27')).toEqual({
        dueDate: '2027-02-28',
        daysUntil: 1,
      });
      expect(nextDueDateInTz(31, '2028-02-27')).toEqual({
        dueDate: '2028-02-29',
        daysUntil: 2,
      });
      expect(nextDueDateInTz(31, '2027-04-29')).toEqual({
        dueDate: '2027-04-30',
        daysUntil: 1,
      });
    });

    it('wraps to the next month (and next year) when due_day has passed', () => {
      expect(nextDueDateInTz(1, '2027-02-27')).toEqual({
        dueDate: '2027-03-01',
        daysUntil: 2,
      });
      expect(nextDueDateInTz(15, '2027-12-20')).toEqual({
        dueDate: '2028-01-15',
        daysUntil: 26,
      });
    });
  });

  describe('isRecurringBillPaidForCycle', () => {
    it('does not treat prior-month payment as paid for upcoming early-month bills (e.g. Jan 31 -> Feb 2)', () => {
      // Paid Jan's bill on Jan 2; on Jan 31, Feb 2 is upcoming in 2 days -> NOT paid for Feb cycle
      expect(isRecurringBillPaidForCycle(2, '2027-01-02', '2027-01-31')).toBe(false);
      // Still paid earlier in Jan before the 3-day Feb window
      expect(isRecurringBillPaidForCycle(2, '2027-01-02', '2027-01-15')).toBe(true);
      // Early payment on Jan 31 for Feb 2 counts as paid on Jan 31, Feb 1, Feb 2, and Feb 10
      expect(isRecurringBillPaidForCycle(2, '2027-01-31', '2027-01-31')).toBe(true);
      expect(isRecurringBillPaidForCycle(2, '2027-01-31', '2027-02-01')).toBe(true);
      expect(isRecurringBillPaidForCycle(2, '2027-01-31', '2027-02-02')).toBe(true);
      expect(isRecurringBillPaidForCycle(2, '2027-01-31', '2027-02-10')).toBe(true);
      // Same-month payment before due day stays paid
      expect(isRecurringBillPaidForCycle(15, '2027-05-10', '2027-05-13')).toBe(true);
      // Month-end due_day=31 paid Jan 31 is NOT paid for Feb 28
      expect(isRecurringBillPaidForCycle(31, '2027-01-31', '2027-02-27')).toBe(false);
    });
  });

  describe('Wave 3 Zod schemas', () => {
    it('keeps bucket optional without defaulting on budgetItemSchema', () => {
      expect(BUDGET_BUCKETS).toEqual(['fixed', 'non_monthly', 'flexible']);

      const withoutBucket = budgetItemSchema.parse({ category: 'Food', monthly_limit: 5000 });
      expect(withoutBucket).toEqual({ category: 'Food', monthly_limit: 5000 });
      expect('bucket' in withoutBucket).toBe(false);

      const withBucket = budgetItemSchema.parse({
        category: 'Bills',
        monthly_limit: 12000,
        bucket: 'fixed',
      });
      expect(withBucket).toEqual({ category: 'Bills', monthly_limit: 12000, bucket: 'fixed' });

      expect(
        budgetItemSchema.safeParse({ category: 'Food', monthly_limit: 5000, bucket: 'savings' })
          .success,
      ).toBe(false);
    });

    it('validates recurring bills and circle share win_note length', () => {
      const bill = recurringBillCreateSchema.parse({
        title: '  Fiber Internet  ',
        amount: '999.50',
        category: 'Bills',
        due_day: '5',
      });
      expect(bill).toEqual({
        title: 'Fiber Internet',
        amount: 999.5,
        category: 'Bills',
        due_day: 5,
      });

      expect(
        recurringBillCreateSchema.safeParse({
          title: 'Bad',
          amount: 100,
          category: 'Bills',
          due_day: 32,
        }).success,
      ).toBe(false);

      expect(recurringBillUpdateSchema.safeParse({}).success).toBe(false);
      expect(recurringBillUpdateSchema.safeParse({ is_active: false }).success).toBe(true);

      const share = circleSharePutSchema.parse({ win_note: '  Shipped Wave 3!  ' });
      expect(share).toEqual({ win_note: 'Shipped Wave 3!' });

      expect(circleSharePutSchema.safeParse({ win_note: 'x'.repeat(141) }).success).toBe(false);
    });
  });
});
