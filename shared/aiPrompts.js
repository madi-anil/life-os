export const AI_PROMPT_PRESETS = {
  exam_timetable: {
    id: 'exam_timetable',
    section: 'tasks',
    label: 'Exam / Study Timetable',
    defaultGoal: 'Clear semester exams',
    defaultFromDate: '2027-02-04',
    defaultToDate: '2027-03-04',
    defaultCount: '6 subjects',
    defaultWindow: 'Weekdays 06:00–08:30 & 19:00–22:00; weekends up to 6 hrs',
    defaultBufferDays: 4,
    requiresAttachments: true,
    outputSchemaHint: 'tasks',
  },
  project_sprint: {
    id: 'project_sprint',
    section: 'tasks',
    label: 'Project Sprint Breakdown',
    defaultGoal: 'Ship milestone deliverables on time',
    defaultFromDate: '2027-01-05',
    defaultToDate: '2027-01-19',
    defaultCount: '3–5 deliverables',
    defaultWindow: 'Focus blocks 09:00–12:00 & 16:00–18:00',
    defaultBufferDays: 2,
    requiresAttachments: false,
    outputSchemaHint: 'tasks',
  },
  daily_rescue: {
    id: 'daily_rescue',
    section: 'today',
    label: 'Daily Time-Block Rescue',
    defaultGoal: 'Finish top priorities without burnout',
    defaultFromDate: '2027-01-01',
    defaultToDate: '2027-01-01',
    defaultCount: 'Top 3 outcomes',
    defaultWindow: 'Remaining IST hours today with 10m breaks',
    defaultBufferDays: 0,
    requiresAttachments: false,
    outputSchemaHint: 'tasks',
  },
  budget_audit: {
    id: 'budget_audit',
    section: 'money',
    label: 'Budget & Savings Audit',
    defaultGoal: 'Reduce discretionary spend and hit savings target',
    defaultFromDate: '2027-01-01',
    defaultToDate: '2027-01-31',
    defaultCount: 'Monthly categories',
    defaultWindow: 'Weekly 15m check-in',
    defaultBufferDays: 0,
    requiresAttachments: true,
    outputSchemaHint: 'summary',
  },
  habit_stack: {
    id: 'habit_stack',
    section: 'tracker',
    label: 'Habit Stack & 2027 Scorecard',
    defaultGoal: 'Stay consistent across Mind, Body, Career, and AI habits',
    defaultFromDate: '2027-01-01',
    defaultToDate: '2027-01-31',
    defaultCount: 'Mind, Body, Career & AI habits',
    defaultWindow: 'Daily morning & evening anchor blocks',
    defaultBufferDays: 0,
    requiresAttachments: false,
    outputSchemaHint: 'tasks',
  },
};

export const PACE_CONFIG = {
  light: { label: 'Light', maxHoursPerDay: '2–3 hrs/day', breakNote: 'Generous buffers' },
  balanced: {
    label: 'Balanced',
    maxHoursPerDay: '4–6 hrs/day',
    breakNote: 'Steady cadence + 1 rest day/wk',
  },
  intensive: {
    label: 'Intensive',
    maxHoursPerDay: '7–9 hrs/day',
    breakNote: 'Deep blocks + short recovery',
  },
};

export function formatBusyScheduleSummary(items = []) {
  if (!Array.isArray(items) || items.length === 0) {
    return '- No existing fixed blocks recorded for this range.';
  }
  const byDate = new Map();
  for (const item of items) {
    const date = String(item?.task_date || item?.date || '').trim();
    if (!date) continue;
    const window =
      item.start_time && item.end_time
        ? `${item.start_time}–${item.end_time}`
        : item.start_time
          ? `${item.start_time}`
          : 'All-day';
    const label = `${window} ${String(item.title || 'Busy').trim()}`.trim();
    const list = byDate.get(date) || [];
    if (list.length < 4) list.push(label);
    byDate.set(date, list);
  }
  const lines = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 35)
    .map(([date, entries]) => `- ${date}: ${entries.join(' · ')}`);
  return lines.length > 0
    ? lines.join('\n')
    : '- No existing fixed blocks recorded for this range.';
}

export function buildManagedAiPrompt(config = {}) {
  const preset = AI_PROMPT_PRESETS[config.presetId] || AI_PROMPT_PRESETS.exam_timetable;
  const pace = PACE_CONFIG[config.pace] || PACE_CONFIG.balanced;
  const goal = (config.goal || preset.defaultGoal).trim();
  const fromDate = (config.fromDate || preset.defaultFromDate).trim();
  const toDate = (config.toDate || preset.defaultToDate).trim();
  const scope = (config.scope || preset.defaultCount).trim();
  const studyWindow = (config.studyWindow || preset.defaultWindow).trim();
  const bufferDays = Math.max(0, Number(config.bufferDays ?? preset.defaultBufferDays) || 0);
  const notes = (config.notes || '').trim();
  const attachPdfs = Boolean(config.attachPdfs);
  const includeBusy = config.includeBusy !== false;

  const lines = [
    'Act as an expert planner and time-management strategist.',
    '',
    `OBJECTIVE: ${goal}`,
    `PERIOD: ${fromDate} to ${toDate} (Timezone: Asia/Kolkata / IST)`,
    `SCOPE: ${scope}`,
    `PACE: ${pace.label} (${pace.maxHoursPerDay}; ${pace.breakNote})`,
    `PREFERRED TIME WINDOW: ${studyWindow}`,
  ];

  if (bufferDays > 0) {
    lines.push(
      `REVISION / BUFFER: Reserve the final ${bufferDays} day(s) for mock tests, wrap-up, and buffer.`,
    );
  }

  if (attachPdfs) {
    lines.push(
      'ATTACHMENTS: I am attaching my subject/syllabus PDFs or reference files to this chat. First provide a concise topic-wise weightage & difficulty analysis per PDF before scheduling.',
    );
  }

  if (includeBusy) {
    lines.push('', 'EXISTING BUSY SCHEDULE (DO NOT DOUBLE-BOOK):');
    lines.push(formatBusyScheduleSummary(config.busyItems));
  }

  if (notes) {
    lines.push('', `EXTRA CONSTRAINTS / NOTES: ${notes}`);
  }

  lines.push(
    '',
    'OUTPUT REQUIREMENTS:',
    '1. Present the topic-wise breakdown and strategy clearly.',
    '2. At the very end, include ONE fenced ```json ... ``` array of actionable tasks using this schema:',
    '```json',
    '[',
    '  {',
    '    "title": "[Subject] Topic or deliverable",',
    '    "date": "YYYY-MM-DD",',
    '    "start_time": "HH:MM",',
    '    "duration_min": 60,',
    '    "energy": "high",',
    '    "notes": "Key subtopics or revision checklist"',
    '  }',
    ']',
    '```',
  );

  return lines.join('\n');
}

function normalizeTime(value) {
  const match = String(value || '')
    .trim()
    .match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return '';
  const hh = String(Math.min(23, Number(match[1]))).padStart(2, '0');
  const mm = String(Math.min(59, Number(match[2]))).padStart(2, '0');
  return `${hh}:${mm}`;
}

function normalizeEnergy(value) {
  const v = String(value || '')
    .toLowerCase()
    .trim();
  return v === 'low' || v === 'high' ? v : 'medium';
}

export function extractAndParsePlanTasks(rawText = '') {
  const text = String(rawText || '').trim();
  if (!text) return { tasks: [], error: 'Paste the AI response containing a JSON task array.' };

  const fencedMatch = text.match(/```json\s*([\s\S]*?)```/i) || text.match(/```\s*([\s\S]*?)```/);
  let candidate = fencedMatch ? fencedMatch[1].trim() : text;

  if (!candidate.startsWith('[')) {
    const start = candidate.indexOf('[');
    const end = candidate.lastIndexOf(']');
    if (start !== -1 && end > start) {
      candidate = candidate.slice(start, end + 1);
    }
  }

  let parsed;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    return {
      tasks: [],
      error: 'Could not parse JSON array. Make sure the AI included a valid [...] block.',
    };
  }

  const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.tasks) ? parsed.tasks : null;
  if (!list) return { tasks: [], error: 'Expected a JSON array of tasks.' };

  const tasks = list
    .map((item, idx) => {
      const title = String(item?.title || '').trim();
      const date = String(item?.date || '').trim();
      if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
      const duration = Number(item?.duration_min ?? item?.durationMin ?? 45);
      return {
        key: `${date}-${title.toLowerCase()}-${idx}`,
        title,
        date,
        start_time: normalizeTime(item?.start_time ?? item?.startTime),
        duration_min: Number.isFinite(duration)
          ? Math.max(10, Math.min(480, Math.round(duration)))
          : 45,
        energy: normalizeEnergy(item?.energy),
        notes: String(item?.notes || '').trim(),
      };
    })
    .filter(Boolean);

  if (tasks.length === 0) {
    return {
      tasks: [],
      error: 'No valid tasks found (each task needs "title" and "date": "YYYY-MM-DD").',
    };
  }

  return { tasks, error: '' };
}

export function annotateDuplicateTasks(tasks = [], existingTasks = []) {
  const existingKeys = new Set(
    (existingTasks || []).map(
      (t) =>
        `${String(t?.task_date || t?.date || '')}::${String(t?.title || '')
          .trim()
          .toLowerCase()}`,
    ),
  );
  return tasks.map((task) => {
    const isDuplicate = existingKeys.has(`${task.date}::${task.title.toLowerCase()}`);
    return { ...task, isDuplicate, selected: !isDuplicate };
  });
}
