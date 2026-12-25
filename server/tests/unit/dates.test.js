import { describe, expect, it } from 'vitest';
import {
  getSkyBand,
  isFutureDateInTz,
  isValidDateString,
  monthDateBounds,
  monthInTz,
  todayInTz,
} from '@life-os/shared';

describe('IST timezone date helpers', () => {
  it('switches date cleanly at midnight in Asia/Kolkata (UTC+5:30)', () => {
    const oneSecBeforeMidnightIST = new Date('2026-12-25T18:29:59Z'); // 23:59:59 IST
    const exactMidnightIST = new Date('2026-12-25T18:30:00Z'); // 00:00:00 IST on Dec 26

    expect(todayInTz(oneSecBeforeMidnightIST, 'Asia/Kolkata')).toBe('2026-12-25');
    expect(todayInTz(exactMidnightIST, 'Asia/Kolkata')).toBe('2026-12-26');
    expect(monthInTz(new Date('2026-12-31T18:30:00Z'), 'Asia/Kolkata')).toBe('2027-01');
  });

  it('checks future dates against APP_TIMEZONE rather than UTC', () => {
    const now = new Date('2026-12-25T19:00:00Z'); // Already Dec 26 00:30 in IST
    expect(isFutureDateInTz('2026-12-26', now, 'Asia/Kolkata')).toBe(false);
    expect(isFutureDateInTz('2026-12-27', now, 'Asia/Kolkata')).toBe(true);
  });

  it('returns the right sky band for dawn, day, dusk, and night in IST', () => {
    expect(getSkyBand(new Date('2026-12-25T00:30:00Z'), 'Asia/Kolkata')).toBe('dawn'); // 06:00 IST
    expect(getSkyBand(new Date('2026-12-25T06:30:00Z'), 'Asia/Kolkata')).toBe('day'); // 12:00 IST
    expect(getSkyBand(new Date('2026-12-25T12:30:00Z'), 'Asia/Kolkata')).toBe('dusk'); // 18:00 IST
    expect(getSkyBand(new Date('2026-12-25T16:30:00Z'), 'Asia/Kolkata')).toBe('night'); // 22:00 IST
  });

  it('validates real calendar dates and computes month bounds', () => {
    expect(isValidDateString('2027-02-28')).toBe(true);
    expect(isValidDateString('2027-02-29')).toBe(false);
    expect(monthDateBounds('2028-02')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
  });
});
