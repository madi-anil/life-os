import { addDaysToDateString, normalizeTimeString } from '@life-os/shared';

function escapeIcsText(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function formatIcsDatePart(dateStr) {
  return String(dateStr || '').replace(/-/g, '');
}

function formatIcsTimePart(timeStr) {
  const norm = normalizeTimeString(timeStr) || '09:00';
  return `${norm.replace(':', '')}00`;
}

function formatUtcStamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Generates an RFC 5545 .ics string for a single Life-OS task using TZID=Asia/Kolkata.
 */
export function buildTaskIcsContent(task, now = new Date()) {
  if (!task || !task.task_date) {
    throw new Error('Task must have a date to export as .ics');
  }

  const uid = `${task.id || 'life-os-task'}@life-os.local`;
  const dtStamp = formatUtcStamp(now);
  const summary = escapeIcsText(task.title || 'Life-OS Task');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//2027 Life-OS//Task Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
  ];

  const startTime = normalizeTimeString(task.start_time);
  const endTime = normalizeTimeString(task.end_time);

  if (startTime) {
    const datePart = formatIcsDatePart(task.task_date);
    lines.push(`DTSTART;TZID=Asia/Kolkata:${datePart}T${formatIcsTimePart(startTime)}`);
    if (endTime && endTime > startTime) {
      lines.push(`DTEND;TZID=Asia/Kolkata:${datePart}T${formatIcsTimePart(endTime)}`);
    } else {
      lines.push(`DTEND;TZID=Asia/Kolkata:${datePart}T${formatIcsTimePart(startTime)}`);
    }
  } else {
    const nextDate = addDaysToDateString(task.task_date, 1);
    lines.push(`DTSTART;VALUE=DATE:${formatIcsDatePart(task.task_date)}`);
    lines.push(`DTEND;VALUE=DATE:${formatIcsDatePart(nextDate)}`);
  }

  lines.push(`SUMMARY:${summary}`);
  lines.push(`DESCRIPTION:${escapeIcsText(`2027 Life-OS task (${task.status || 'TODO'})`)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR', '');

  return lines.join('\r\n');
}

export function downloadTaskIcs(task) {
  const ics = buildTaskIcsContent(task);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const slug = String(task.title || 'task')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug || 'task'}-${task.task_date}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
