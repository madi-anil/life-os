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
