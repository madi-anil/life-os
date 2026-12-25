import { describe, expect, it } from 'vitest';
import { formatSummaryRows } from '../../src/services/expenseSummary.js';

describe('expenseSummary formatting', () => {
  it('converts SQL-rounded numeric strings cleanly without float drift', () => {
    const rows = [
      { category: 'Food', total: '1800.00', count: 3 },
      { category: 'Travel', total: '450.55', count: 2 },
    ];
    const result = formatSummaryRows(rows, { total: '2250.55' });
    expect(result).toEqual({
      total: 2250.55,
      byCategory: [
        { category: 'Food', total: 1800, count: 3 },
        { category: 'Travel', total: 450.55, count: 2 },
      ],
    });
  });

  it('returns zero and empty array when no rows exist', () => {
    expect(formatSummaryRows([], { total: '0' })).toEqual({
      total: 0,
      byCategory: [],
    });
  });
});
