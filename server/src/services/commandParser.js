function parseTimeToken(raw) {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/\./g, '');
  if (cleaned === 'noon') return '12:00';
  if (cleaned === 'midnight') return '00:00';

  const m12 = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/);
  if (m12) {
    let hour = Number(m12[1]);
    const minute = m12[2] ? Number(m12[2]) : 0;
    if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
    if (m12[3] === 'pm' && hour !== 12) hour += 12;
    if (m12[3] === 'am' && hour === 12) hour = 0;
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }

  const m24 = cleaned.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (m24) {
    return `${String(Number(m24[1])).padStart(2, '0')}:${m24[2]}`;
  }

  return null;
}

/**
 * Deterministic command bar parser. No AI.
 * Supports:
 * - "move <task> to <time>"
 * - "add <task> at <time>"
 * - "done <task>"
 */
export function parseCommand(input) {
  const text = String(input || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!text) {
    return { type: 'unknown', error: 'Type a command like "add gym at 6 PM"' };
  }

  const moveMatch = text.match(/^move\s+(.+?)\s+to\s+(.+)$/i);
  if (moveMatch) {
    const query = moveMatch[1].trim();
    const time = parseTimeToken(moveMatch[2]);
    if (!query || !time) {
      return { type: 'unknown', error: 'Use: move <task> to <time> (e.g. "move lunch to 2 PM")' };
    }
    return { type: 'move', query, time };
  }

  const addMatch = text.match(/^add\s+(.+?)\s+at\s+(.+)$/i);
  if (addMatch) {
    const title = addMatch[1].trim();
    const time = parseTimeToken(addMatch[2]);
    if (!title || !time) {
      return { type: 'unknown', error: 'Use: add <task> at <time> (e.g. "add gym at 6 PM")' };
    }
    return { type: 'add', title, time };
  }

  const doneMatch = text.match(/^done\s+(.+)$/i);
  if (doneMatch) {
    const query = doneMatch[1].trim();
    if (!query) {
      return { type: 'unknown', error: 'Use: done <task> (e.g. "done report")' };
    }
    return { type: 'done', query };
  }

  return {
    type: 'unknown',
    error: 'Try "move lunch to 2 PM", "add gym at 6 PM", or "done report"',
  };
}

export function matchTasksByQuery(tasks, query) {
  const needle = query.trim().toLowerCase();
  const exact = tasks.filter((t) => t.title.trim().toLowerCase() === needle);
  if (exact.length > 0) return exact;
  return tasks.filter((t) => t.title.toLowerCase().includes(needle));
}
