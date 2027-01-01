import { describe, expect, it } from 'vitest';
import {
  AI_PROMPT_PRESETS,
  annotateDuplicateTasks,
  buildManagedAiPrompt,
  extractAndParsePlanTasks,
  formatBusyScheduleSummary,
} from '../../../shared/aiPrompts.js';

describe('aiPrompts', () => {
  describe('formatBusyScheduleSummary', () => {
    it('returns fallback copy for empty or non-array inputs', () => {
      expect(formatBusyScheduleSummary([])).toBe(
        '- No existing fixed blocks recorded for this range.',
      );
      expect(formatBusyScheduleSummary(null)).toBe(
        '- No existing fixed blocks recorded for this range.',
      );
      expect(formatBusyScheduleSummary([{ title: 'Missing date' }])).toBe(
        '- No existing fixed blocks recorded for this range.',
      );
    });

    it('reads both task_date and date and formats time windows cleanly', () => {
      const summary = formatBusyScheduleSummary([
        { task_date: '2027-02-05', start_time: '09:00', end_time: '10:30', title: 'Lecture' },
        { date: '2027-02-05', start_time: '14:00', title: 'Lab check-in' },
        { date: '2027-02-04', title: 'College fest' },
      ]);

      expect(summary).toBe(
        [
          '- 2027-02-04: All-day College fest',
          '- 2027-02-05: 09:00–10:30 Lecture · 14:00 Lab check-in',
        ].join('\n'),
      );
    });

    it('caps entries to 4 per date and 35 dates total', () => {
      const sameDay = Array.from({ length: 6 }, (_, i) => ({
        task_date: '2027-02-10',
        title: `Block ${i + 1}`,
      }));
      const sameDaySummary = formatBusyScheduleSummary(sameDay);
      expect(sameDaySummary).toBe(
        '- 2027-02-10: All-day Block 1 · All-day Block 2 · All-day Block 3 · All-day Block 4',
      );

      const manyDays = Array.from({ length: 40 }, (_, i) => {
        const month = i < 28 ? '01' : '02';
        const day = String(i < 28 ? i + 1 : i - 27).padStart(2, '0');
        return { date: `2027-${month}-${day}`, title: `Day ${i + 1}` };
      });
      const lines = formatBusyScheduleSummary(manyDays).split('\n');
      expect(lines).toHaveLength(35);
      expect(lines[0]).toContain('2027-01-01');
      expect(lines[34]).toContain('2027-02-07');
    });
  });

  describe('buildManagedAiPrompt', () => {
    it('includes goal, date range, pace, buffer days, PDF instructions, and busy schedule', () => {
      const prompt = buildManagedAiPrompt({
        presetId: 'exam_timetable',
        goal: 'Ace finals',
        fromDate: '2027-02-04',
        toDate: '2027-03-04',
        scope: '5 subjects',
        studyWindow: '06:00–09:00',
        pace: 'intensive',
        bufferDays: 3,
        attachPdfs: true,
        includeBusy: true,
        busyItems: [
          { task_date: '2027-02-06', start_time: '10:00', end_time: '12:00', title: 'Mock viva' },
        ],
        notes: 'Focus extra on Calculus',
      });

      expect(prompt).toContain('OBJECTIVE: Ace finals');
      expect(prompt).toContain('PERIOD: 2027-02-04 to 2027-03-04 (Timezone: Asia/Kolkata / IST)');
      expect(prompt).toContain('SCOPE: 5 subjects');
      expect(prompt).toContain('PACE: Intensive (7–9 hrs/day; Deep blocks + short recovery)');
      expect(prompt).toContain('PREFERRED TIME WINDOW: 06:00–09:00');
      expect(prompt).toContain('REVISION / BUFFER: Reserve the final 3 day(s)');
      expect(prompt).toContain('ATTACHMENTS: I am attaching my subject/syllabus PDFs');
      expect(prompt).toContain('EXISTING BUSY SCHEDULE (DO NOT DOUBLE-BOOK):');
      expect(prompt).toContain('- 2027-02-06: 10:00–12:00 Mock viva');
      expect(prompt).toContain('EXTRA CONSTRAINTS / NOTES: Focus extra on Calculus');
      expect(prompt).toContain('```json');
    });

    it('omits buffer, attachment, and busy sections when disabled', () => {
      const prompt = buildManagedAiPrompt({
        presetId: 'daily_rescue',
        bufferDays: 0,
        attachPdfs: false,
        includeBusy: false,
      });

      expect(prompt).toContain(`OBJECTIVE: ${AI_PROMPT_PRESETS.daily_rescue.defaultGoal}`);
      expect(prompt).not.toContain('REVISION / BUFFER:');
      expect(prompt).not.toContain('ATTACHMENTS:');
      expect(prompt).not.toContain('EXISTING BUSY SCHEDULE');
    });

    it('supports the habit_stack preset', () => {
      const prompt = buildManagedAiPrompt({ presetId: 'habit_stack' });
      expect(prompt).toContain(`OBJECTIVE: ${AI_PROMPT_PRESETS.habit_stack.defaultGoal}`);
    });
  });

  describe('extractAndParsePlanTasks', () => {
    it('extracts a fenced json block with surrounding prose and normalizes fields', () => {
      const raw = [
        'Here is your study schedule:',
        '```json',
        JSON.stringify([
          {
            title: '  Algorithms Revision  ',
            date: '2027-02-05',
            start_time: '7:05',
            duration_min: 999,
            energy: 'HIGH',
            notes: 'Focus on DP',
          },
          {
            title: 'Light Flashcards',
            date: '2027-02-06',
            startTime: '25:99',
            durationMin: 4,
            energy: 'unknown',
          },
          {
            title: 'Skip Invalid Date',
            date: '05-02-2027',
          },
        ]),
        '```',
        'Good luck with exams!',
      ].join('\n');

      const result = extractAndParsePlanTasks(raw);
      expect(result.error).toBe('');
      expect(result.tasks).toEqual([
        {
          key: '2027-02-05-algorithms revision-0',
          title: 'Algorithms Revision',
          date: '2027-02-05',
          start_time: '07:05',
          duration_min: 480,
          energy: 'high',
          notes: 'Focus on DP',
        },
        {
          key: '2027-02-06-light flashcards-1',
          title: 'Light Flashcards',
          date: '2027-02-06',
          start_time: '23:59',
          duration_min: 10,
          energy: 'medium',
          notes: '',
        },
      ]);
    });

    it('parses a raw JSON array and applies defaults for missing fields', () => {
      const raw = JSON.stringify([{ title: 'Ship MVP', date: '2027-01-12' }]);
      const result = extractAndParsePlanTasks(raw);
      expect(result.error).toBe('');
      expect(result.tasks).toEqual([
        {
          key: '2027-01-12-ship mvp-0',
          title: 'Ship MVP',
          date: '2027-01-12',
          start_time: '',
          duration_min: 45,
          energy: 'medium',
          notes: '',
        },
      ]);
    });

    it('returns helpful errors for empty, malformed, or non-array inputs', () => {
      expect(extractAndParsePlanTasks('   ').error).toContain('Paste the AI response');
      expect(extractAndParsePlanTasks('```json\n{bad json\n```').error).toContain(
        'Could not parse JSON array',
      );
      expect(extractAndParsePlanTasks('{"foo":"bar"}').error).toBe(
        'Expected a JSON array of tasks.',
      );
      expect(extractAndParsePlanTasks('[{"title":"No date"}]').error).toContain(
        'No valid tasks found',
      );
    });
  });

  describe('annotateDuplicateTasks', () => {
    it('flags duplicates by task_date or date plus case-insensitive title and sets selected false', () => {
      const tasks = [
        { key: '1', title: 'Read Chapter 1', date: '2027-02-05' },
        { key: '2', title: 'Practice SQL', date: '2027-02-06' },
        { key: '3', title: 'Mock Test', date: '2027-02-07' },
      ];
      const existing = [
        { task_date: '2027-02-05', title: '  read chapter 1  ' },
        { date: '2027-02-06', title: 'PRACTICE SQL' },
        { task_date: '2027-02-08', title: 'Mock Test' },
      ];

      expect(annotateDuplicateTasks(tasks, existing)).toEqual([
        {
          key: '1',
          title: 'Read Chapter 1',
          date: '2027-02-05',
          isDuplicate: true,
          selected: false,
        },
        { key: '2', title: 'Practice SQL', date: '2027-02-06', isDuplicate: true, selected: false },
        { key: '3', title: 'Mock Test', date: '2027-02-07', isDuplicate: false, selected: true },
      ]);
    });
  });
});
