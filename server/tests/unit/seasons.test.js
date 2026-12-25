import { describe, expect, it } from 'vitest';
import { getSeason } from '@life-os/shared';

describe('getSeason month boundaries in APP_TIMEZONE (Asia/Kolkata)', () => {
  it('maps every month of the year to the expected season', () => {
    const expected = {
      1: 'winter',
      2: 'winter',
      3: 'summer',
      4: 'summer',
      5: 'summer',
      6: 'monsoon',
      7: 'monsoon',
      8: 'monsoon',
      9: 'monsoon',
      10: 'autumn',
      11: 'autumn',
      12: 'winter',
    };

    for (let month = 1; month <= 12; month += 1) {
      const mm = String(month).padStart(2, '0');
      const instant = new Date(`2027-${mm}-15T12:00:00+05:30`);
      expect(getSeason(instant, 'Asia/Kolkata')).toBe(expected[month]);
    }
  });

  it('switches cleanly at midnight IST on every season boundary', () => {
    // Winter (Feb) -> Summer (Mar): Feb 28 23:59:59 IST = 18:29:59Z
    expect(getSeason(new Date('2027-02-28T18:29:59Z'), 'Asia/Kolkata')).toBe('winter');
    expect(getSeason(new Date('2027-02-28T18:30:00Z'), 'Asia/Kolkata')).toBe('summer');

    // Summer (May) -> Monsoon (Jun): May 31 23:59:59 IST = 18:29:59Z
    expect(getSeason(new Date('2027-05-31T18:29:59Z'), 'Asia/Kolkata')).toBe('summer');
    expect(getSeason(new Date('2027-05-31T18:30:00Z'), 'Asia/Kolkata')).toBe('monsoon');

    // Monsoon (Sep) -> Autumn (Oct): Sep 30 23:59:59 IST = 18:29:59Z
    expect(getSeason(new Date('2027-09-30T18:29:59Z'), 'Asia/Kolkata')).toBe('monsoon');
    expect(getSeason(new Date('2027-09-30T18:30:00Z'), 'Asia/Kolkata')).toBe('autumn');

    // Autumn (Nov) -> Winter (Dec): Nov 30 23:59:59 IST = 18:29:59Z
    expect(getSeason(new Date('2027-11-30T18:29:59Z'), 'Asia/Kolkata')).toBe('autumn');
    expect(getSeason(new Date('2027-11-30T18:30:00Z'), 'Asia/Kolkata')).toBe('winter');
  });

  it('respects leap-year Feb 29 as winter in Asia/Kolkata', () => {
    expect(getSeason(new Date('2028-02-29T18:29:59Z'), 'Asia/Kolkata')).toBe('winter');
    expect(getSeason(new Date('2028-02-29T18:30:00Z'), 'Asia/Kolkata')).toBe('summer');
  });
});
