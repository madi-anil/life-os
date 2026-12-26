import { describe, expect, it } from 'vitest';
import { taskQuerySchema } from '@life-os/shared';
import { buildTaskIcsContent } from '../../../client/src/lib/icsExport.js';

describe('Scoped updates: .ics export & task range schema', () => {
  it('generates timed RFC 5545 .ics content with TZID=Asia/Kolkata', () => {
    const ics = buildTaskIcsContent(
      {
        id: '11111111-1111-4111-8111-111111111111',
        title: 'Dentist, checkup; follow-up',
        task_date: '2026-12-28',
        start_time: '10:30',
        end_time: '11:15',
        status: 'TODO',
      },
      new Date('2026-12-26T12:00:00.000Z'),
    );

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('DTSTART;TZID=Asia/Kolkata:20261228T103000');
    expect(ics).toContain('DTEND;TZID=Asia/Kolkata:20261228T111500');
    expect(ics).toContain('SUMMARY:Dentist\\, checkup\\; follow-up');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('generates all-day .ics content when task has no start_time', () => {
    const ics = buildTaskIcsContent({
      id: '22222222-2222-4222-8222-222222222222',
      title: 'Renew passport',
      task_date: '2026-12-31',
      start_time: null,
      end_time: null,
      status: 'TODO',
    });

    expect(ics).toContain('DTSTART;VALUE=DATE:20261231');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
  });

  it('validates optional from and to date filters on taskQuerySchema', () => {
    expect(taskQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-31' }).success).toBe(true);
    expect(taskQuerySchema.safeParse({ from: 'bad-date' }).success).toBe(false);
  });
});
