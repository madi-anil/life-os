import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REMINDER_PREFS,
  REMINDER_LEAD_OPTIONS,
  collectDueReminders,
  normalizeReminderPrefs,
} from '@life-os/shared';

describe('Reminders & Alarms shared helpers', () => {
  it('exposes defaults and normalizes invalid or partial device preferences safely', () => {
    expect(REMINDER_LEAD_OPTIONS).toEqual([0, 5, 10, 15, 30]);
    expect(DEFAULT_REMINDER_PREFS).toEqual({
      enabled: true,
      soundEnabled: true,
      browserNotifications: false,
      taskLeadMin: 10,
      checkInTime: '20:30',
      tasksEnabled: true,
      focusEnabled: true,
      dailyCheckInEnabled: true,
      billsEnabled: true,
    });

    expect(
      normalizeReminderPrefs({
        enabled: false,
        taskLeadMin: 99,
        checkInTime: 'bad-time',
        browserNotifications: true,
      }),
    ).toEqual({
      ...DEFAULT_REMINDER_PREFS,
      enabled: false,
      taskLeadMin: 10,
      checkInTime: '20:30',
      browserNotifications: true,
    });

    expect(normalizeReminderPrefs({ taskLeadMin: '15', checkInTime: '21:15' })).toMatchObject({
      taskLeadMin: 15,
      checkInTime: '21:15',
    });
  });

  it('triggers scheduled task reminders in Asia/Kolkata inside the lead window and deduplicates', () => {
    // 2027-02-10 08:50 IST == 2027-02-10T03:20:00Z
    const now = new Date('2027-02-10T03:20:00.000Z');
    const tasks = [
      {
        id: 't1',
        title: 'Standup sync',
        status: 'TODO',
        task_date: '2027-02-10',
        start_time: '09:00',
      },
      {
        id: 't2',
        title: 'Completed task',
        status: 'DONE',
        task_date: '2027-02-10',
        start_time: '09:00',
      },
      {
        id: 't3',
        title: 'Later task',
        status: 'TODO',
        task_date: '2027-02-10',
        start_time: '10:00',
      },
      {
        id: 't4',
        title: 'Stale morning task',
        status: 'TODO',
        task_date: '2027-02-10',
        start_time: '08:00',
      },
    ];

    const due = collectDueReminders({
      now,
      timeZone: 'Asia/Kolkata',
      prefs: {
        ...DEFAULT_REMINDER_PREFS,
        taskLeadMin: 10,
        dailyCheckInEnabled: false,
        billsEnabled: false,
      },
      tasks,
      firedKeys: [],
    });

    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({
      key: 'task:2027-02-10:t1:10',
      kind: 'task',
      title: 'Upcoming task',
      route: '/tasks',
    });
    expect(due[0].body).toContain('Standup sync');
    expect(due[0].body).toContain('in 10 min');

    // Already fired -> must not repeat
    const secondRun = collectDueReminders({
      now,
      timeZone: 'Asia/Kolkata',
      prefs: {
        ...DEFAULT_REMINDER_PREFS,
        taskLeadMin: 10,
        dailyCheckInEnabled: false,
        billsEnabled: false,
      },
      tasks,
      firedKeys: new Set([due[0].key]),
    });
    expect(secondRun).toEqual([]);
  });

  it('triggers evening check-in after checkInTime only when habits, water, or Wrap Up remain open', () => {
    // 20:29 IST -> before 20:30 checkInTime
    const beforeCheckIn = new Date('2027-02-10T14:59:00.000Z');
    expect(
      collectDueReminders({
        now: beforeCheckIn,
        timeZone: 'Asia/Kolkata',
        prefs: { ...DEFAULT_REMINDER_PREFS, tasksEnabled: false, billsEnabled: false },
        habits: [{ id: 'h1', is_active: true, today_status: null }],
        todayLog: { water_count: 2, wrapped_up_at: null },
      }),
    ).toEqual([]);

    // 20:30 IST -> triggers once with summary of open items
    const atCheckIn = new Date('2027-02-10T15:00:00.000Z');
    const due = collectDueReminders({
      now: atCheckIn,
      timeZone: 'Asia/Kolkata',
      prefs: { ...DEFAULT_REMINDER_PREFS, tasksEnabled: false, billsEnabled: false },
      habits: [{ id: 'h1', is_active: true, today_status: null }],
      todayLog: { water_count: 2, wrapped_up_at: null },
    });
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({
      key: 'checkin:2027-02-10',
      kind: 'checkin',
      route: '/today',
    });
    expect(due[0].body).toContain('1 habit remaining');
    expect(due[0].body).toContain('Water 2/8');
    expect(due[0].body).toContain('Wrap Up Day pending');

    // Suppressed when all habits done/frozen, water >= 8, and wrapped up
    const allDone = collectDueReminders({
      now: atCheckIn,
      timeZone: 'Asia/Kolkata',
      prefs: { ...DEFAULT_REMINDER_PREFS, tasksEnabled: false, billsEnabled: false },
      habits: [{ id: 'h1', is_active: true, today_status: 'DONE' }],
      todayLog: { water_count: 8, wrapped_up_at: '2027-02-10T14:50:00Z' },
    });
    expect(allDone).toEqual([]);
  });

  it('triggers upcoming unpaid recurring bill alerts and respects disabled toggles', () => {
    const now = new Date('2027-02-10T06:00:00.000Z'); // 11:30 IST
    const upcomingBills = [
      {
        id: 'b1',
        title: 'Internet',
        amount: 999,
        due_day: 10,
        days_until_due: 0,
        paid_this_cycle: false,
        is_active: true,
      },
      {
        id: 'b2',
        title: 'Power',
        amount: 1500,
        due_day: 12,
        days_until_due: 2,
        paid_this_cycle: true,
        is_active: true,
      },
    ];

    const due = collectDueReminders({
      now,
      timeZone: 'Asia/Kolkata',
      prefs: { ...DEFAULT_REMINDER_PREFS, tasksEnabled: false, dailyCheckInEnabled: false },
      upcomingBills,
    });
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({
      key: 'bill:2027-02-10:b1',
      kind: 'bill',
      route: '/money',
    });
    expect(due[0].body).toContain('Internet');
    expect(due[0].body).toContain('due today');

    // Disabled master switch -> []
    expect(
      collectDueReminders({
        now,
        timeZone: 'Asia/Kolkata',
        prefs: { ...DEFAULT_REMINDER_PREFS, enabled: false },
        upcomingBills,
      }),
    ).toEqual([]);
  });
});
