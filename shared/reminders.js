import {
  DEFAULT_TIMEZONE,
  isValidHHMM,
  minutesNowInTz,
  normalizeTimeString,
  timeToMinutes,
  todayInTz,
} from './dates.js';
import { DEFAULT_WATER_TARGET, normalizeUserPreferences } from './schemas.js';

export const REMINDER_LEAD_OPTIONS = Object.freeze([0, 5, 10, 15, 30]);

export const DEFAULT_REMINDER_PREFS = Object.freeze({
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

function formatInrSimple(amount) {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

/**
 * Coerces device-stored reminder preferences to valid safe defaults.
 */
export function normalizeReminderPrefs(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_REMINDER_PREFS };
  }

  const parsedLead = Number(raw.taskLeadMin);
  const taskLeadMin = REMINDER_LEAD_OPTIONS.includes(parsedLead)
    ? parsedLead
    : DEFAULT_REMINDER_PREFS.taskLeadMin;

  const checkInMatch =
    typeof raw.checkInTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.checkInTime.trim());
  const checkInTime = checkInMatch ? raw.checkInTime.trim() : DEFAULT_REMINDER_PREFS.checkInTime;

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_REMINDER_PREFS.enabled,
    soundEnabled:
      typeof raw.soundEnabled === 'boolean'
        ? raw.soundEnabled
        : DEFAULT_REMINDER_PREFS.soundEnabled,
    browserNotifications:
      typeof raw.browserNotifications === 'boolean'
        ? raw.browserNotifications
        : DEFAULT_REMINDER_PREFS.browserNotifications,
    taskLeadMin,
    checkInTime,
    tasksEnabled:
      typeof raw.tasksEnabled === 'boolean'
        ? raw.tasksEnabled
        : DEFAULT_REMINDER_PREFS.tasksEnabled,
    focusEnabled:
      typeof raw.focusEnabled === 'boolean'
        ? raw.focusEnabled
        : DEFAULT_REMINDER_PREFS.focusEnabled,
    dailyCheckInEnabled:
      typeof raw.dailyCheckInEnabled === 'boolean'
        ? raw.dailyCheckInEnabled
        : DEFAULT_REMINDER_PREFS.dailyCheckInEnabled,
    billsEnabled:
      typeof raw.billsEnabled === 'boolean'
        ? raw.billsEnabled
        : DEFAULT_REMINDER_PREFS.billsEnabled,
  };
}

/**
 * Evaluates which due alarms/reminders should trigger right now in timeZone
 * without repeating any key already recorded in firedKeys.
 */
export function collectDueReminders({
  now = new Date(),
  timeZone = DEFAULT_TIMEZONE,
  prefs = DEFAULT_REMINDER_PREFS,
  userPrefs = null,
  tasks = [],
  habits = [],
  todayLog = null,
  upcomingBills = [],
  firedKeys = [],
} = {}) {
  const safePrefs = normalizeReminderPrefs(prefs);
  const safeUserPrefs = userPrefs ? normalizeUserPreferences(userPrefs) : null;
  const hasOptInAddons = Boolean(
    safeUserPrefs?.waterReminder?.enabled || safeUserPrefs?.bathReminder?.enabled,
  );
  if (!safePrefs.enabled && !hasOptInAddons) {
    return [];
  }

  const seen = firedKeys instanceof Set ? firedKeys : new Set(firedKeys || []);
  const todayStr = todayInTz(now, timeZone);
  const nowMins = minutesNowInTz(now, timeZone);
  const due = [];

  if (safePrefs.enabled && safePrefs.tasksEnabled && Array.isArray(tasks)) {
    const leadMin = safePrefs.taskLeadMin;
    for (const task of tasks) {
      if (!task || task.status === 'DONE' || task.task_date !== todayStr || !task.start_time) {
        continue;
      }
      const startLabel = normalizeTimeString(task.start_time);
      const startMins = timeToMinutes(startLabel);
      if (startMins === null) continue;

      const triggerMins = Math.max(0, startMins - leadMin);
      const staleAfterMins = Math.min(24 * 60, startMins + 15);
      if (nowMins < triggerMins || nowMins >= staleAfterMins) continue;

      const key = `task:${todayStr}:${task.id}:${leadMin}`;
      if (seen.has(key)) continue;

      const minsUntil = startMins - nowMins;
      due.push({
        key,
        kind: 'task',
        title: minsUntil <= 0 ? 'Task starting now' : 'Upcoming task',
        body:
          minsUntil > 0
            ? `${task.title} at ${startLabel} (in ${minsUntil} min)`
            : `${task.title} (${startLabel})`,
        route: '/tasks',
        ctaLabel: 'Open Tasks',
      });
    }
  }

  if (safePrefs.enabled && safePrefs.dailyCheckInEnabled) {
    const checkInMins = timeToMinutes(safePrefs.checkInTime) ?? 20 * 60 + 30;
    const key = `checkin:${todayStr}`;
    if (nowMins >= checkInMins && !seen.has(key)) {
      const openHabits = (habits || []).filter(
        (h) => h && h.is_active !== false && !h.today_status,
      ).length;
      const waterCount = Number(todayLog?.water_count || 0);
      const waterPending = waterCount < DEFAULT_WATER_TARGET;
      const wrapPending = !todayLog?.wrapped_up_at;

      const parts = [];
      if (openHabits > 0) {
        parts.push(`${openHabits} habit${openHabits === 1 ? '' : 's'} remaining`);
      }
      if (waterPending) {
        parts.push(`Water ${waterCount}/${DEFAULT_WATER_TARGET}`);
      }
      if (wrapPending) {
        parts.push('Wrap Up Day pending');
      }

      if (parts.length > 0) {
        due.push({
          key,
          kind: 'checkin',
          title: 'Evening check-in',
          body: parts.join(' · '),
          route: '/today',
          ctaLabel: 'Open Today',
        });
      }
    }
  }

  if (safePrefs.enabled && safePrefs.billsEnabled && Array.isArray(upcomingBills)) {
    for (const bill of upcomingBills) {
      if (!bill || bill.is_active === false || bill.paid_this_cycle) continue;
      if (
        typeof bill.days_until_due !== 'number' ||
        bill.days_until_due < 0 ||
        bill.days_until_due > 3
      ) {
        continue;
      }
      const key = `bill:${todayStr}:${bill.id}`;
      if (seen.has(key)) continue;

      const dueText =
        bill.days_until_due === 0
          ? 'due today'
          : `due in ${bill.days_until_due} day${bill.days_until_due === 1 ? '' : 's'}`;
      due.push({
        key,
        kind: 'bill',
        title: 'Upcoming bill reminder',
        body: `${bill.title} (${formatInrSimple(bill.amount)}) is ${dueText}`,
        route: '/money',
        ctaLabel: 'Open Money',
      });
    }
  }

  if (safeUserPrefs?.waterReminder?.enabled) {
    const wr = safeUserPrefs.waterReminder;
    const startMins = timeToMinutes(wr.startTime) ?? 9 * 60;
    const endMins = timeToMinutes(wr.endTime) ?? 21 * 60;
    const waterCount = Number(todayLog?.water_count || 0);
    if (nowMins >= startMins && nowMins <= endMins && waterCount < wr.targetGlasses) {
      const slot = Math.floor((nowMins - startMins) / wr.intervalMin);
      const key = `addon:water:${todayStr}:${slot}`;
      if (!seen.has(key)) {
        due.push({
          key,
          kind: 'addon-water',
          title: 'Time for a glass of water',
          body: `${waterCount} / ${wr.targetGlasses} glasses logged today.`,
          route: '/today',
          ctaLabel: '+1 glass',
        });
      }
    }
  }

  if (safeUserPrefs?.bathReminder?.enabled && !todayLog?.bath_done) {
    const br = safeUserPrefs.bathReminder;
    const targetMins = timeToMinutes(br.time) ?? 8 * 60;
    const key = `addon:bath:${todayStr}`;
    if (nowMins >= targetMins && !seen.has(key)) {
      due.push({
        key,
        kind: 'addon-bath',
        title: 'Daily bath check-in',
        body: 'Fresh reset ready — mark today complete once done.',
        route: '/today',
        ctaLabel: 'Log bath',
      });
    }
  }

  return due;
}

/**
 * Evaluates opt-in Lunch, Tea/Coffee, and Dinner break reminders with strict HH:MM validation.
 */
export function evaluateMealBreaks(
  todayLog,
  mealBreaks,
  logsReady = true,
  now = new Date(),
  timeZone = DEFAULT_TIMEZONE,
) {
  if (!logsReady || !mealBreaks) return [];
  const todayISO = todayInTz(now, timeZone);
  const nowMinutes = minutesNowInTz(now, timeZone);
  const alerts = [];

  if (mealBreaks.lunchEnabled && isValidHHMM(mealBreaks.lunchTime) && !todayLog?.lunchLogged) {
    if (nowMinutes >= timeToMinutes(mealBreaks.lunchTime)) {
      alerts.push({
        id: `lunch-${todayISO}`,
        kind: 'lunch',
        title: 'Lunch Break',
        message: `Scheduled at ${mealBreaks.lunchTime}. Pause work and recharge with a calm meal.`,
        severity: 'info',
      });
    }
  }
  if (mealBreaks.teaEnabled && isValidHHMM(mealBreaks.teaTime) && !todayLog?.teaLogged) {
    if (nowMinutes >= timeToMinutes(mealBreaks.teaTime)) {
      alerts.push({
        id: `tea-${todayISO}`,
        kind: 'tea',
        title: 'Tea / Coffee Break',
        message: `Optional break at ${mealBreaks.teaTime}. Step away for 5–10 minutes.`,
        severity: 'info',
      });
    }
  }
  if (mealBreaks.dinnerEnabled && isValidHHMM(mealBreaks.dinnerTime) && !todayLog?.dinnerLogged) {
    if (nowMinutes >= timeToMinutes(mealBreaks.dinnerTime)) {
      alerts.push({
        id: `dinner-${todayISO}`,
        kind: 'dinner',
        title: 'Dinner Break',
        message: `Scheduled at ${mealBreaks.dinnerTime}. Wind down and enjoy your evening meal.`,
        severity: 'info',
      });
    }
  }
  return alerts;
}

/**
 * Picks the next due reminder that should trigger an audible alarm right now,
 * respecting snoozed timestamps and alerts already dismissed/rung for this cycle.
 */
export function getNextAlarmTrigger(
  alerts,
  snoozedUntilById = {},
  dismissedIds = new Set(),
  nowMs = Date.now(),
) {
  for (const alert of alerts) {
    if (dismissedIds.has(alert.id)) continue;
    const snoozeUntil = snoozedUntilById[alert.id] || 0;
    if (snoozeUntil > nowMs) continue;
    return alert;
  }
  return null;
}

/**
 * Clamps configurable snooze duration in minutes to [1, 60], falling back on non-finite/empty input.
 */
export function clampSnoozeMinutes(value, fallback = 10) {
  if (
    value === null ||
    value === undefined ||
    typeof value === 'boolean' ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return fallback;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(1, Math.min(60, Math.round(num)));
}

/**
 * Returns whether ringing alarms should repeat gently until stopped or snoozed (default true).
 */
export function getAlarmRepeatPref(prefs) {
  return prefs?.alarmRepeat !== false;
}

/**
 * Evaluates user-defined custom alarms (Wake Up, Yoga, Medicine, etc.)
 * honoring Mon–Sun weekday repeats and firing at most once per day once logged/stopped.
 */
export function evaluateCustomAlarms(
  customAlarms,
  now = new Date(),
  timeZone = DEFAULT_TIMEZONE,
) {
  if (!Array.isArray(customAlarms) || customAlarms.length === 0) return [];
  const todayISO = todayInTz(now, timeZone);
  const [y, m, d] = todayISO.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  const nowMinutes = minutesNowInTz(now, timeZone);
  const alerts = [];

  for (const alarm of customAlarms) {
    if (!alarm?.enabled || !isValidHHMM(alarm.time)) continue;
    if (alarm.lastTriggeredDate === todayISO) continue;
    if (Array.isArray(alarm.days) && alarm.days.length > 0 && !alarm.days.includes(weekday)) {
      continue;
    }
    if (nowMinutes >= timeToMinutes(alarm.time)) {
      alerts.push({
        id: `custom-${alarm.id}-${todayISO}`,
        kind: 'custom',
        title: alarm.label || 'Custom Alarm',
        message: `Scheduled custom alarm (${alarm.time}).`,
        severity: 'warn',
        sound: alarm.sound,
        customAlarmId: alarm.id,
      });
    }
  }
  return alerts;
}
