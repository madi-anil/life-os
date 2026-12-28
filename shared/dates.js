export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

const formatterCache = new Map();

function getFormatter(timeZone) {
  const tz = timeZone || DEFAULT_TIMEZONE;
  if (!formatterCache.has(tz)) {
    formatterCache.set(
      tz,
      new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }),
    );
  }
  return formatterCache.get(tz);
}

/**
 * Returns local calendar parts in the target IANA timezone.
 */
export function getPartsInTz(date = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const parts = getFormatter(timeZone).formatToParts(date);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hour = map.hour === '24' ? '00' : map.hour;
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: Number(hour),
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

/**
 * Returns YYYY-MM-DD for the given instant in timeZone (defaults to Asia/Kolkata).
 */
export function todayInTz(date = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const { year, month, day } = getPartsInTz(date, timeZone);
  return `${year}-${month}-${day}`;
}

/**
 * Returns YYYY-MM for the given instant in timeZone.
 */
export function monthInTz(date = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const { year, month } = getPartsInTz(date, timeZone);
  return `${year}-${month}`;
}

/**
 * Returns current minutes since midnight (0..1439) in timeZone.
 */
export function minutesNowInTz(date = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const { hour, minute } = getPartsInTz(date, timeZone);
  return hour * 60 + minute;
}

/**
 * Returns the sky time-of-day band for the given instant in timeZone.
 * Dawn 05:00-07:59, Day 08:00-16:59, Dusk 17:00-19:59, Night 20:00-04:59.
 */
export function getSkyBand(date = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const { hour } = getPartsInTz(date, timeZone);
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

/**
 * Returns the season for the given instant in timeZone (defaults to Asia/Kolkata).
 * Winter: Dec-Feb, Summer: Mar-May, Monsoon: Jun-Sep, Autumn: Oct-Nov.
 */
export function getSeason(date = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const month = Number(getPartsInTz(date, timeZone).month);
  if (month === 12 || month === 1 || month === 2) return 'winter';
  if (month >= 3 && month <= 5) return 'summer';
  if (month >= 6 && month <= 9) return 'monsoon';
  return 'autumn';
}

export function isValidDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Strictly validates non-empty 24-hour HH:MM time strings.
 */
export function isValidHHMM(value) {
  if (typeof value !== 'string') return false;
  return HHMM_REGEX.test(value.trim());
}

/**
 * Shifts a YYYY-MM-DD date string by deltaDays (alias of addDaysToDateString).
 */
export function shiftDays(refDateISO, deltaDays) {
  return addDaysToDateString(refDateISO, deltaDays);
}

export function isFutureDateInTz(dateStr, now = new Date(), timeZone = DEFAULT_TIMEZONE) {
  return dateStr > todayInTz(now, timeZone);
}

/**
 * Returns inclusive YYYY-MM-DD start and end bounds for a YYYY-MM month.
 */
export function monthDateBounds(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  return {
    start: `${y}-${mm}-01`,
    end: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

/**
 * Shifts a YYYY-MM-DD date string by deltaDays using UTC calendar math.
 */
export function addDaysToDateString(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function normalizeTimeString(value) {
  if (!value) return null;
  const match = String(value).match(/^(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : null;
}

export function timeToMinutes(timeStr) {
  if (!timeStr) return null;
  const match = String(timeStr).match(/^(\d{2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToTime(totalMinutes) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function greetingForBand(band) {
  switch (band) {
    case 'dawn':
      return 'Good morning';
    case 'day':
      return 'Good afternoon';
    case 'dusk':
      return 'Good evening';
    default:
      return 'Quiet hours';
  }
}

/**
 * Returns { weekStart, weekEnd } (Monday-Sunday) for the ISO week containing `input` in `timeZone`.
 */
export function isoWeekBoundsInTz(input = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const dateStr = isValidDateString(input)
    ? input
    : todayInTz(input instanceof Date ? input : new Date(input), timeZone);
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const offsetFromMonday = (dt.getUTCDay() + 6) % 7;
  const weekStart = addDaysToDateString(dateStr, -offsetFromMonday);
  const weekEnd = addDaysToDateString(weekStart, 6);
  return { weekStart, weekEnd };
}

/**
 * Returns 2027 year progress for the 365-Day Dot Grid wallpaper studio in `timeZone`.
 */
export function dayOfYear2027(input = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const todayStr = isValidDateString(input)
    ? input
    : todayInTz(input instanceof Date ? input : new Date(input), timeZone);

  if (todayStr < '2027-01-01') {
    return { year: 2027, totalDays: 365, todayStr, dayIndex: null, elapsedCount: 0 };
  }
  if (todayStr > '2027-12-31') {
    return { year: 2027, totalDays: 365, todayStr, dayIndex: null, elapsedCount: 365 };
  }

  const [, m, d] = todayStr.split('-').map(Number);
  const dayIndex = Math.floor((Date.UTC(2027, m - 1, d) - Date.UTC(2027, 0, 1)) / 86400000) + 1;
  return {
    year: 2027,
    totalDays: 365,
    todayStr,
    dayIndex,
    elapsedCount: dayIndex - 1,
  };
}

/**
 * Computes the next upcoming due date (YYYY-MM-DD) for a recurring bill `dueDay` (1..31)
 * relative to `todayStr` (YYYY-MM-DD or Date in DEFAULT_TIMEZONE), clamping to month-end.
 * Returns { dueDate, daysUntil } where 0 <= daysUntil <= 3 indicates the 3-day upcoming window.
 */
export function nextDueDateInTz(dueDay, todayInput = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const todayStr = isValidDateString(todayInput)
    ? todayInput
    : todayInTz(todayInput instanceof Date ? todayInput : new Date(todayInput), timeZone);

  const [ty, tm, td] = todayStr.split('-').map(Number);
  const clampedDue = Math.max(1, Math.min(31, Math.trunc(Number(dueDay))));

  const lastDayThisMonth = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  let dy = ty;
  let dm = tm;
  let dd = Math.min(clampedDue, lastDayThisMonth);
  let dueDate = `${dy}-${String(dm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;

  if (dueDate < todayStr) {
    dm += 1;
    if (dm > 12) {
      dm = 1;
      dy += 1;
    }
    const lastDayNextMonth = new Date(Date.UTC(dy, dm, 0)).getUTCDate();
    dd = Math.min(clampedDue, lastDayNextMonth);
    dueDate = `${dy}-${String(dm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  }

  const daysUntil = Math.round((Date.UTC(dy, dm - 1, dd) - Date.UTC(ty, tm - 1, td)) / 86400000);
  return { dueDate, daysUntil };
}

function dateDiffDays(aStr, bStr) {
  const [ay, am, ad] = aStr.split('-').map(Number);
  const [by, bm, bd] = bStr.split('-').map(Number);
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86400000);
}

/**
 * Determines whether a recurring bill has already been paid for the active billing cycle.
 * Judges cross-month upcoming bills (0..3 days away) against next_due_date's month or a
 * 3-day early payment window before dueDate so Jan 31 does not treat a Jan 2 payment as Feb's.
 */
export function isRecurringBillPaidForCycle(
  dueDay,
  lastPaidOn,
  todayInput = new Date(),
  timeZone = DEFAULT_TIMEZONE,
) {
  if (!lastPaidOn) return false;

  const todayStr = isValidDateString(todayInput)
    ? todayInput
    : todayInTz(todayInput instanceof Date ? todayInput : new Date(todayInput), timeZone);
  const paidStr = String(lastPaidOn).slice(0, 10);
  if (!isValidDateString(paidStr) || paidStr > todayStr) return false;

  const { dueDate, daysUntil } = nextDueDateInTz(dueDay, todayStr, timeZone);

  if (daysUntil <= 3) {
    const daysBeforeDue = dateDiffDays(dueDate, paidStr);
    return (
      paidStr.slice(0, 7) === dueDate.slice(0, 7) || (daysBeforeDue >= 0 && daysBeforeDue <= 3)
    );
  }

  const currentMonth = todayStr.slice(0, 7);
  if (paidStr.slice(0, 7) === currentMonth) return true;

  const [ty, tm] = todayStr.split('-').map(Number);
  const monthStart = `${ty}-${String(tm).padStart(2, '0')}-01`;
  const thisMonthDue = nextDueDateInTz(dueDay, monthStart, timeZone).dueDate;
  const daysBeforeThisMonthDue = dateDiffDays(thisMonthDue, paidStr);
  return daysBeforeThisMonthDue >= 0 && daysBeforeThisMonthDue <= 3;
}
