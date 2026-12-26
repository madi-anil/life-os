import { describe, expect, it } from 'vitest';
import { guessExpenseCategory, parseQuickCapture } from '../../../client/src/lib/quickCapture.js';
import { isRetryableWakeStatus } from '../../../client/src/api/client.js';
import { formatExportMarkdown } from '../../src/services/exportMarkdown.js';

describe('Phase 4 Quick Capture parser', () => {
  const today = '2026-12-26';

  it('parses t:, e:, ick:, and d: shorthand accurately', () => {
    expect(parseQuickCapture('t: Call dentist tomorrow', today)).toEqual({
      kind: 'task',
      label: 'Task',
      route: '/tasks',
      payload: { title: 'Call dentist tomorrow', task_date: today, on_board: false },
    });

    expect(parseQuickCapture('e: 180 auto', today)).toEqual({
      kind: 'expense',
      label: 'Expense',
      route: '/money',
      payload: { title: 'auto', amount: 180, category: 'Travel', spent_on: today },
    });

    expect(parseQuickCapture('e: ₹250.50 coffee with friends', today)).toEqual({
      kind: 'expense',
      label: 'Expense',
      route: '/money',
      payload: {
        title: 'coffee with friends',
        amount: 250.5,
        category: 'Food',
        spent_on: today,
      },
    });

    expect(parseQuickCapture('ick: Doomscrolling -> Charge phone outside', today)).toEqual({
      kind: 'ick',
      label: 'Ick',
      route: '/icks',
      payload: { title: 'Doomscrolling', counter_goal: 'Charge phone outside' },
    });

    expect(parseQuickCapture('d: Great walk after rain.', today)).toEqual({
      kind: 'diary',
      label: 'Diary note',
      route: '/diary',
      payload: {
        entry_date: today,
        title: 'Great walk after rain.',
        content: 'Great walk after rain.',
        template_type: 'blank',
      },
    });
  });

  it('guesses expense categories and rejects invalid shorthand', () => {
    expect(guessExpenseCategory('Uber to airport')).toBe('Travel');
    expect(guessExpenseCategory('Masala chai')).toBe('Food');
    expect(guessExpenseCategory('Wifi bill')).toBe('Bills');
    expect(guessExpenseCategory('Amazon book')).toBe('Shopping');
    expect(guessExpenseCategory('Haircut')).toBe('Other');

    expect(parseQuickCapture('', today).error).toBeTruthy();
    expect(parseQuickCapture('hello world', today).error).toBeTruthy();
    expect(parseQuickCapture('t:   ', today).error).toBeTruthy();
    expect(parseQuickCapture('e: auto', today).error).toBeTruthy();
    expect(parseQuickCapture('e: 0 tea', today).error).toBeTruthy();
  });

  it('marks only 502/503 as retryable cold-start statuses', () => {
    expect(isRetryableWakeStatus(502)).toBe(true);
    expect(isRetryableWakeStatus(503)).toBe(true);
    expect(isRetryableWakeStatus(401)).toBe(false);
    expect(isRetryableWakeStatus(500)).toBe(false);
    expect(isRetryableWakeStatus(404)).toBe(false);
  });

  it('formats personal export payload as readable Markdown', () => {
    const md = formatExportMarkdown({
      exported_at: '2026-12-26T15:00:00.000Z',
      timezone: 'Asia/Kolkata',
      profile: { name: 'Maya', username: 'maya' },
      diary_entries: [
        {
          entry_date: '2026-12-26',
          title: 'Calm evening',
          mood_emoji: '🤩',
          tags: ['tea', 'reading'],
          content: 'Finished chapter 4.',
        },
      ],
      goals: [{ title: 'Run 5k', color_token: 'leaf' }],
      habits: [{ title: 'Walk 20 min', target_per_week: 5, is_active: true }],
      tasks: [{ title: 'Book tickets', status: 'DONE', task_date: '2026-12-26' }],
      icks: [{ title: 'Late snacks', counter_goal: 'Herbal tea at 9 PM' }],
      daily_logs: [
        {
          log_date: '2026-12-26',
          water_count: 6,
          focus_minutes: 25,
          mood_pixel: 'peak_great',
          bath_done: true,
          reflection_note: 'Good pace.',
        },
      ],
      expenses: [{ spent_on: '2026-12-26', title: 'Auto', amount: '180.00', category: 'Travel' }],
      budgets: [{ category: 'Travel', bucket: 'flexible', monthly_limit: '3000.00' }],
    });

    expect(md).toContain('# 2027 Life-OS Personal Export');
    expect(md).toContain('## Diary Entries (1)');
    expect(md).toContain('Calm evening 🤩');
    expect(md).toContain('#tea #reading');
    expect(md).toContain('- [x] Book tickets — DONE (2026-12-26)');
    expect(md).toContain('₹180.00 (Travel)');
  });
});
