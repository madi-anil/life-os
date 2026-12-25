import { describe, expect, it } from 'vitest';
import { findScheduleOverlaps, planDay } from '../../src/services/planDay.js';

describe('planDay', () => {
  it('places high energy tasks in the morning and never overlaps existing blocks', () => {
    const tasks = [
      {
        id: 'busy-1',
        title: 'Standup',
        status: 'TODO',
        task_date: '2027-01-10',
        start_time: '09:00',
        end_time: '10:00',
        duration_min: 60,
        energy_level: 'medium',
      },
      {
        id: 'high-1',
        title: 'Deep writing',
        status: 'TODO',
        task_date: '2027-01-10',
        start_time: null,
        end_time: null,
        duration_min: 60,
        energy_level: 'high',
      },
      {
        id: 'low-1',
        title: 'Inbox cleanup',
        status: 'TODO',
        task_date: null,
        start_time: null,
        end_time: null,
        duration_min: 30,
        energy_level: 'low',
      },
    ];

    const plan = planDay({ date: '2027-01-10', tasks, isToday: false });
    expect(plan.placements).toHaveLength(2);
    expect(plan.placements[0]).toMatchObject({
      id: 'high-1',
      start_time: '10:00',
      end_time: '11:00',
    });
    expect(plan.placements[1]).toMatchObject({
      id: 'low-1',
      start_time: '17:00',
      end_time: '17:30',
    });

    const combined = [
      tasks[0],
      ...plan.placements.map((p) => ({
        id: p.id,
        title: p.title,
        task_date: p.task_date,
        start_time: p.start_time,
        end_time: p.end_time,
      })),
    ];
    expect(findScheduleOverlaps(combined)).toEqual([]);
  });

  it('rounds start time up to next 15 minutes when planning today', () => {
    const plan = planDay({
      date: '2027-01-10',
      isToday: true,
      nowMinutes: 10 * 60 + 4,
      tasks: [
        {
          id: 't1',
          title: 'Plan sprint',
          status: 'TODO',
          task_date: '2027-01-10',
          start_time: null,
          end_time: null,
          duration_min: 45,
          energy_level: 'high',
        },
      ],
    });
    expect(plan.placements[0]).toMatchObject({ start_time: '10:15', end_time: '11:00' });
  });

  it('detects overlapping schedule blocks', () => {
    const overlaps = findScheduleOverlaps([
      { id: 'a', title: 'A', task_date: '2027-01-10', start_time: '10:00', end_time: '11:00' },
      { id: 'b', title: 'B', task_date: '2027-01-10', start_time: '10:30', end_time: '11:30' },
    ]);
    expect(overlaps).toEqual([{ date: '2027-01-10', first: 'A', second: 'B' }]);
  });

  it('reports tasks that do not fit in the day window as unplaced', () => {
    const plan = planDay({
      date: '2027-01-10',
      isToday: true,
      nowMinutes: 20 * 60 + 45,
      tasks: [
        {
          id: 'too-long',
          title: 'Deep build',
          status: 'TODO',
          task_date: '2027-01-10',
          start_time: null,
          end_time: null,
          duration_min: 60,
          energy_level: 'high',
        },
      ],
    });
    expect(plan.placements).toHaveLength(0);
    expect(plan.unplaced).toHaveLength(1);
  });
});
