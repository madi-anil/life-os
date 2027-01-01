const DEFAULT_TZ = 'Asia/Kolkata';

export function hourInTz(date = new Date(), timeZone = DEFAULT_TZ) {
  const dt = date instanceof Date ? date : new Date(date);
  const raw = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(dt);
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return 0;
  return parsed === 24 ? 0 : parsed;
}

export function greetingForHour(hour) {
  const h = ((Math.floor(Number(hour) || 0) % 24) + 24) % 24;
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function greetingInTz(date = new Date(), timeZone = DEFAULT_TZ) {
  return greetingForHour(hourInTz(date, timeZone));
}
