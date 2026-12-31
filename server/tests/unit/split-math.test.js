import { describe, expect, it } from 'vitest';
import {
  buildUpiPaymentUri,
  computeGroupBalances,
  computeSharesPaise,
  fromPaise,
  simplifyDebts,
  toPaise,
} from '@life-os/shared';

describe('shared/splitMath', () => {
  describe('toPaise and fromPaise', () => {
    it('converts valid rupee numbers and numeric strings to exact integer paise and back', () => {
      expect(toPaise(100)).toBe(10000);
      expect(toPaise(12.34)).toBe(1234);
      expect(toPaise('99.95')).toBe(9995);
      expect(toPaise(' 0.01 ')).toBe(1);
      expect(toPaise(0.1 + 0.2)).toBe(30);

      expect(fromPaise(10000)).toBe(100);
      expect(fromPaise(1234)).toBe(12.34);
      expect(fromPaise(-255)).toBe(-2.55);
      expect(fromPaise(0)).toBe(0);
      expect(fromPaise(15075n)).toBe(150.75);
    });

    it('rejects <= 0, non-finite, boolean, nullish, and empty values', () => {
      for (const bad of [
        0,
        -1,
        -0.01,
        '0',
        '-50',
        NaN,
        Infinity,
        -Infinity,
        true,
        false,
        '',
        '   ',
        null,
        undefined,
        {},
      ]) {
        expect(() => toPaise(bad)).toThrow();
      }
      for (const badPaise of [NaN, Infinity, -Infinity]) {
        expect(() => fromPaise(badPaise)).toThrow();
      }
    });
  });

  describe('computeSharesPaise', () => {
    it('splits equal amounts with deterministic remainder allocation summing strictly to amountPaise', () => {
      const shares = computeSharesPaise({
        amountPaise: 10000,
        splitType: 'equal',
        memberIds: ['m1', 'm2', 'm3'],
      });

      expect(shares).toEqual({ m1: 3334, m2: 3333, m3: 3333 });
      const sum = Object.values(shares).reduce((acc, v) => acc + v, 0);
      expect(sum).toBe(10000);
    });

    it('validates exact splits and throws on mismatched sum', () => {
      const valid = computeSharesPaise({
        amountPaise: 5000,
        splitType: 'exact',
        memberIds: ['m1', 'm2', 'm3'],
        exactSharesPaise: { m1: 2500, m2: 1500, m3: 1000 },
      });
      expect(valid).toEqual({ m1: 2500, m2: 1500, m3: 1000 });

      expect(() =>
        computeSharesPaise({
          amountPaise: 5000,
          splitType: 'exact',
          memberIds: ['m1', 'm2', 'm3'],
          exactSharesPaise: { m1: 2500, m2: 1500, m3: 999 },
        }),
      ).toThrow(/sum/i);
    });

    it('allocates percent splits strictly summing to amountPaise and rejects invalid percent sums', () => {
      const repeating = computeSharesPaise({
        amountPaise: 10000,
        splitType: 'percent',
        memberIds: ['m1', 'm2', 'm3'],
        percentShares: { m1: 33.33, m2: 33.33, m3: 33.34 },
      });
      expect(Object.values(repeating).reduce((acc, v) => acc + v, 0)).toBe(10000);
      expect(repeating).toEqual({ m1: 3333, m2: 3333, m3: 3334 });

      const oddTotal = computeSharesPaise({
        amountPaise: 1001,
        splitType: 'percent',
        memberIds: ['m1', 'm2', 'm3'],
        percentShares: [50, 25, 25],
      });
      expect(Object.values(oddTotal).reduce((acc, v) => acc + v, 0)).toBe(1001);
      expect(oddTotal).toEqual({ m1: 501, m2: 250, m3: 250 });

      expect(() =>
        computeSharesPaise({
          amountPaise: 10000,
          splitType: 'percent',
          memberIds: ['m1', 'm2', 'm3'],
          percentShares: { m1: 50, m2: 20, m3: 20 },
        }),
      ).toThrow(/100/);
    });
  });

  describe('computeGroupBalances', () => {
    it('maintains strict zero-sum conservation across multiple expenses and settlements', () => {
      const members = [
        { id: 'a', display_name: 'Alice', upi_id: 'alice@okaxis' },
        { id: 'b', display_name: 'Bob', upi_id: 'bob@okaxis' },
        { id: 'c', display_name: 'Cara', upi_id: 'cara@okaxis' },
      ];
      const expenses = [
        {
          paid_by_member_id: 'a',
          amount_paise: 9000,
          shares_json: { a: 3000, b: 3000, c: 3000 },
        },
        {
          paid_by_member_id: 'b',
          amount_paise: 3000,
          shares_json: { a: 1000, b: 1000, c: 1000 },
        },
      ];
      const settlements = [
        {
          from_member_id: 'c',
          to_member_id: 'a',
          amount_paise: 2500,
        },
      ];

      const balances = computeGroupBalances({ members, expenses, settlements });
      // Net before settlement: a = +5000, b = -1000, c = -4000
      // After c pays a 2500: a = +2500, b = -1000, c = -1500
      expect(balances.map((b) => ({ id: b.memberId, netPaise: b.netPaise }))).toEqual([
        { id: 'a', netPaise: 2500 },
        { id: 'b', netPaise: -1000 },
        { id: 'c', netPaise: -1500 },
      ]);
      expect(balances.reduce((acc, b) => acc + b.netPaise, 0)).toBe(0);
    });

    it('throws on non-member payer/participant or share sum mismatch', () => {
      const members = [{ id: 'a' }, { id: 'b' }];

      expect(() =>
        computeGroupBalances({
          members,
          expenses: [
            {
              paid_by_member_id: 'outsider',
              amount_paise: 1000,
              shares_json: { a: 500, b: 500 },
            },
          ],
        }),
      ).toThrow(/not a group member/i);

      expect(() =>
        computeGroupBalances({
          members,
          expenses: [
            {
              paid_by_member_id: 'a',
              amount_paise: 1000,
              shares_json: { a: 500, outsider: 500 },
            },
          ],
        }),
      ).toThrow(/not a group member/i);

      expect(() =>
        computeGroupBalances({
          members,
          expenses: [
            {
              paid_by_member_id: 'a',
              amount_paise: 1000,
              shares_json: { a: 400, b: 500 },
            },
          ],
        }),
      ).toThrow(/does not match/i);
    });
  });

  describe('simplifyDebts', () => {
    it('collapses an A->B->C chain into a single A->C transfer with zero-sum conservation', () => {
      // A owes B 5000, B owes C 5000 => net: A=-5000, B=0, C=+5000
      const balances = computeGroupBalances({
        members: [{ id: 'A' }, { id: 'B' }, { id: 'C' }],
        expenses: [
          { paid_by_member_id: 'B', amount_paise: 10000, shares_json: { A: 5000, B: 5000 } },
          { paid_by_member_id: 'C', amount_paise: 10000, shares_json: { B: 5000, C: 5000 } },
        ],
      });

      const transfers = simplifyDebts(balances);
      expect(transfers).toEqual([{ fromMemberId: 'A', toMemberId: 'C', amountPaise: 5000 }]);

      // Verify applying transfers zeros out all member balances
      const remaining = new Map(balances.map((b) => [b.memberId, b.netPaise]));
      for (const t of transfers) {
        remaining.set(t.fromMemberId, remaining.get(t.fromMemberId) + t.amountPaise);
        remaining.set(t.toMemberId, remaining.get(t.toMemberId) - t.amountPaise);
      }
      expect([...remaining.values()]).toEqual([0, 0, 0]);
    });

    it('minimizes transfers and preserves exact conservation on multi-party balances', () => {
      const balances = [
        { memberId: 'A', netPaise: -7000 },
        { memberId: 'B', netPaise: -3000 },
        { memberId: 'C', netPaise: 6000 },
        { memberId: 'D', netPaise: 4000 },
      ];
      const transfers = simplifyDebts(balances);
      expect(transfers.length).toBeLessThanOrEqual(3);

      const remaining = new Map(balances.map((b) => [b.memberId, b.netPaise]));
      for (const t of transfers) {
        expect(t.amountPaise).toBeGreaterThan(0);
        remaining.set(t.fromMemberId, remaining.get(t.fromMemberId) + t.amountPaise);
        remaining.set(t.toMemberId, remaining.get(t.toMemberId) - t.amountPaise);
      }
      expect([...remaining.values()]).toEqual([0, 0, 0, 0]);
    });
  });

  describe('buildUpiPaymentUri', () => {
    it('builds a valid upi://pay deep link with encoded fields', () => {
      const uri = buildUpiPaymentUri({
        upiId: 'alice@okaxis',
        payeeName: 'Alice Rao',
        amountRupees: 150.5,
        note: 'Goa Trip settle',
      });
      expect(uri).toBe(
        'upi://pay?pa=alice%40okaxis&pn=Alice%20Rao&am=150.50&cu=INR&tn=Goa%20Trip%20settle',
      );
    });

    it('rejects missing upiId or <= 0 amount', () => {
      expect(() => buildUpiPaymentUri({ upiId: '', amountRupees: 100 })).toThrow(/upiId/i);
      expect(() => buildUpiPaymentUri({ amountRupees: 100 })).toThrow(/upiId/i);
      expect(() => buildUpiPaymentUri({ upiId: 'alice@okaxis', amountRupees: 0 })).toThrow(
        /greater than 0/i,
      );
      expect(() => buildUpiPaymentUri({ upiId: 'alice@okaxis', amountRupees: -25 })).toThrow(
        /greater than 0/i,
      );
    });
  });
});
