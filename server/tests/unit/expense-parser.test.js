import { describe, expect, it } from 'vitest';
import {
  computeUtrDedupeKey,
  inferExpenseCategory,
  parseBankSms,
  parseExpenseShorthand,
} from '@life-os/shared';

const TODAY = '2026-12-15';

describe('shared/expenseParser', () => {
  describe('parseExpenseShorthand', () => {
    it.each([
      {
        input: 'chai 30',
        expected: {
          ok: true,
          title: 'Chai',
          merchant: null,
          amount: 30,
          category: 'Food',
          entry_type: 'expense',
          payment_method: 'upi',
          tags: [],
          spent_on: TODAY,
          source: 'manual',
        },
      },
      {
        input: 'uber 340 yesterday',
        expected: {
          ok: true,
          title: 'Uber',
          merchant: 'Uber',
          amount: 340,
          category: 'Travel',
          entry_type: 'expense',
          payment_method: 'upi',
          tags: [],
          spent_on: '2026-12-14',
          source: 'manual',
        },
      },
      {
        input: 'swiggy 480 #dinner via gpay',
        expected: {
          ok: true,
          title: 'Swiggy',
          merchant: 'Swiggy',
          amount: 480,
          category: 'Food',
          entry_type: 'expense',
          payment_method: 'upi',
          tags: ['dinner'],
          spent_on: TODAY,
          source: 'manual',
        },
      },
      {
        input: 'salary +55000',
        expected: {
          ok: true,
          title: 'Salary',
          merchant: null,
          amount: 55000,
          category: 'Other',
          entry_type: 'income',
          payment_method: 'upi',
          tags: [],
          spent_on: TODAY,
          source: 'manual',
        },
      },
      {
        input: 'chaar sau khana kal',
        expected: {
          ok: true,
          title: 'Khana',
          merchant: null,
          amount: 400,
          category: 'Food',
          entry_type: 'expense',
          payment_method: 'upi',
          tags: [],
          spent_on: '2026-12-14',
          source: 'manual',
        },
      },
      {
        input: 'do hazaar metro',
        expected: {
          ok: true,
          title: 'Metro',
          merchant: null,
          amount: 2000,
          category: 'Travel',
          entry_type: 'expense',
          payment_method: 'upi',
          tags: [],
          spent_on: TODAY,
          source: 'manual',
        },
      },
      {
        input: 'dedh sau doodh',
        expected: {
          ok: true,
          title: 'Doodh',
          merchant: null,
          amount: 150,
          category: 'Food',
          entry_type: 'expense',
          payment_method: 'upi',
          tags: [],
          spent_on: TODAY,
          source: 'manual',
        },
      },
    ])('parses "$input"', ({ input, expected }) => {
      expect(parseExpenseShorthand(input, { today: TODAY })).toEqual(expected);
    });

    it('extracts card/cash/bank_transfer methods, explicit ISO dates, and unique lowercase tags', () => {
      expect(
        parseExpenseShorthand('Amazon 1299 2026-12-10 via card #Books #books #Gift', {
          today: TODAY,
        }),
      ).toEqual({
        ok: true,
        title: 'Amazon',
        merchant: 'Amazon',
        amount: 1299,
        category: 'Shopping',
        entry_type: 'expense',
        payment_method: 'card',
        tags: ['books', 'gift'],
        spent_on: '2026-12-10',
        source: 'manual',
      });

      expect(parseExpenseShorthand('sabzi 85 via cash', { today: TODAY }).payment_method).toBe(
        'cash',
      );
      expect(parseExpenseShorthand('rent 15000 via neft', { today: TODAY })).toMatchObject({
        ok: true,
        amount: 15000,
        category: 'Bills',
        payment_method: 'bank_transfer',
      });
    });

    it('returns ok: false when input is empty or lacks a valid amount', () => {
      expect(parseExpenseShorthand('', { today: TODAY })).toMatchObject({ ok: false });
      expect(parseExpenseShorthand('   ', { today: TODAY })).toMatchObject({ ok: false });
      expect(parseExpenseShorthand('chai only', { today: TODAY })).toMatchObject({ ok: false });
      expect(parseExpenseShorthand(null, { today: TODAY })).toMatchObject({ ok: false });
    });
  });

  describe('parseBankSms', () => {
    it('parses HDFC/SBI/ICICI debit SMS alerts with merchant and deterministic dedupe_hash', () => {
      const hdfc = parseBankSms(
        'HDFC Bank: Rs. 480.00 debited from A/c XX1234 on 15-12-26 to Swiggy via UPI Ref 412345678901',
        { today: TODAY },
      );
      expect(hdfc).toMatchObject({
        ok: true,
        entry_type: 'expense',
        amount: 480,
        merchant: 'Swiggy',
        category: 'Food',
        payment_method: 'upi',
        spent_on: '2026-12-15',
        source: 'sms',
        utr: '412345678901',
        dedupe_hash: computeUtrDedupeKey('412345678901'),
      });
      expect(hdfc.dedupe_hash).toMatch(/^utr:[0-9a-f]{32}$/);

      const sbi = parseBankSms(
        'Dear SBI User, your A/c X1234-debited by Rs 1,250.50 on 14Dec26 trf to Uber India Refno 612345678902',
        { today: TODAY },
      );
      expect(sbi).toMatchObject({
        ok: true,
        entry_type: 'expense',
        amount: 1250.5,
        merchant: 'Uber India',
        category: 'Travel',
        spent_on: '2026-12-14',
        source: 'sms',
        utr: '612345678902',
        dedupe_hash: computeUtrDedupeKey('612345678902'),
      });

      const icici = parseBankSms(
        'ICICI Bank Card XX9012 spent INR 899.00 at Amazon on 15/12/2026 Ref No 712345678903',
        { today: TODAY },
      );
      expect(icici).toMatchObject({
        ok: true,
        entry_type: 'expense',
        amount: 899,
        merchant: 'Amazon',
        category: 'Shopping',
        payment_method: 'card',
        spent_on: '2026-12-15',
        source: 'sms',
        utr: '712345678903',
        dedupe_hash: computeUtrDedupeKey('712345678903'),
      });
    });

    it('parses credit SMS alerts as income', () => {
      const credit = parseBankSms(
        'INR 55,000.00 credited to your A/c XX5678 on 01-12-2026 Info: Acme Corp Payroll Ref 998877665544',
        { today: TODAY },
      );
      expect(credit).toMatchObject({
        ok: true,
        entry_type: 'income',
        amount: 55000,
        merchant: 'Acme Corp Payroll',
        payment_method: 'bank_transfer',
        spent_on: '2026-12-01',
        source: 'sms',
        utr: '998877665544',
        dedupe_hash: computeUtrDedupeKey('998877665544'),
      });
    });

    it('returns ok: false when SMS is empty or lacks a transaction amount', () => {
      expect(parseBankSms('', { today: TODAY })).toMatchObject({ ok: false });
      expect(parseBankSms('Your OTP is 123456', { today: TODAY })).toMatchObject({ ok: false });
    });
  });

  describe('computeUtrDedupeKey & inferExpenseCategory', () => {
    it('computes identical dedupe keys for the same UTR and distinct keys for different UTRs', () => {
      const k1 = computeUtrDedupeKey('412345678901');
      const k2 = computeUtrDedupeKey('412345678901');
      const kNormalized = computeUtrDedupeKey(' 4123 45678901 ');
      const kOther = computeUtrDedupeKey('412345678902');

      expect(k1).toMatch(/^utr:[0-9a-f]{32}$/);
      expect(k1).toBe(k2);
      expect(k1).toBe(kNormalized);
      expect(k1).not.toBe(kOther);
      expect(computeUtrDedupeKey('')).toBeNull();
      expect(computeUtrDedupeKey(null)).toBeNull();
    });

    it('infers expense categories from text and tags', () => {
      expect(inferExpenseCategory('electricity bill')).toBe('Bills');
      expect(inferExpenseCategory('unknown shop', ['dinner'])).toBe('Food');
      expect(inferExpenseCategory('miscellaneous')).toBe('Other');
    });
  });
});
