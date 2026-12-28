import { DEFAULT_TIMEZONE, shiftDays, todayInTz } from './dates.js';

const MOOD_SCORES = {
  rough: 1,
  low: 2,
  okay: 3,
  good: 4,
  great: 5,
  peak_great: 6,
};

export function getMoodScore(level) {
  if (!level) return 0;
  return MOOD_SCORES[level] ?? 0;
}

export function getWeekDates(now = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const today = todayInTz(now, timeZone);
  const dates = [];
  for (let i = 6; i >= 0; i--) {
    dates.push(shiftDays(today, -i));
  }
  return dates;
}

export function computePersonalWeeklyRecap(state, now = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const dates = getWeekDates(now, timeZone);
  const dateSet = new Set(dates);
  const startDate = dates[0];
  const endDate = dates[dates.length - 1];

  const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
  const habits = Array.isArray(state?.habits) ? state.habits : [];
  const focusSessions = Array.isArray(state?.focusSessions) ? state.focusSessions : [];
  const moods = Array.isArray(state?.moods) ? state.moods : [];
  const healthLogs = Array.isArray(state?.healthLogs) ? state.healthLogs : [];
  const eveningWrapUps = Array.isArray(state?.eveningWrapUps) ? state.eveningWrapUps : [];
  const prefs = state?.prefs || {};

  const completedTasks = tasks.filter(
    (t) => t.completed && (dateSet.has(t.dueDate) || dateSet.has((t.createdAt || '').slice(0, 10))),
  ).length;
  const openTasks = tasks.filter((t) => !t.completed).length;

  let habitCompletions = 0;
  for (const h of habits) {
    for (const d of h.completedDates || []) {
      if (dateSet.has(d)) habitCompletions++;
    }
  }

  const focusMinutes = focusSessions
    .filter((s) => dateSet.has((s.endedAt || '').slice(0, 10)))
    .reduce((sum, s) => sum + (Number(s.durationMinutes) || 0), 0);

  const moodByDate = new Map(moods.map((m) => [m.date, m.level]));
  const moodSeries = dates.map((d) => {
    const level = moodByDate.get(d) || null;
    return { date: d, level, score: getMoodScore(level) };
  });
  const loggedMoods = moodSeries.filter((m) => m.level !== null);
  const moodLoggedDays = loggedMoods.length;
  const avgMoodScore =
    moodLoggedDays > 0
      ? Math.round((loggedMoods.reduce((s, m) => s + m.score, 0) / moodLoggedDays) * 10) / 10
      : null;

  let dominantMood = null;
  if (loggedMoods.length > 0) {
    const counts = new Map();
    for (const m of loggedMoods) {
      counts.set(m.level, (counts.get(m.level) || 0) + 1);
    }
    dominantMood = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }

  const targetWater = Math.max(1, prefs.waterReminder?.targetGlasses || 8);
  let waterGoalDays = 0;
  let mealsLoggedCount = 0;
  for (const l of healthLogs) {
    if (!dateSet.has(l.date)) continue;
    if ((l.waterGlasses || 0) >= targetWater) waterGoalDays++;
    if (l.lunchLogged) mealsLoggedCount++;
    if (l.dinnerLogged) mealsLoggedCount++;
    if (l.teaLogged) mealsLoggedCount++;
  }

  const wrapUpDays = eveningWrapUps.filter((w) => dateSet.has(w.date)).length;

  return {
    startDate,
    endDate,
    completedTasks,
    openTasks,
    habitCompletions,
    focusMinutes,
    avgMoodScore,
    moodLoggedDays,
    dominantMood,
    waterGoalDays,
    mealsLoggedCount,
    wrapUpDays,
    moodSeries,
  };
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasForbiddenKeys(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 5) return false;
  if (Array.isArray(obj)) {
    return obj.slice(0, 50).some((item) => hasForbiddenKeys(item, depth + 1));
  }
  for (const k of Object.keys(obj)) {
    if (FORBIDDEN_KEYS.has(k)) return true;
    const v = obj[k];
    if (v && typeof v === 'object' && hasForbiddenKeys(v, depth + 1)) return true;
  }
  return false;
}

export function validateBackupJson(rawText) {
  if (!rawText || rawText.trim().length < 2) {
    return { ok: false, error: 'Backup file is empty.' };
  }
  if (rawText.length > 5_000_000) {
    return { ok: false, error: 'Backup file is too large (max 5 MB).' };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Invalid JSON file. Please select a valid Life-OS backup.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }
  if (hasForbiddenKeys(parsed)) {
    return { ok: false, error: 'Backup contains disallowed keys and was rejected.' };
  }

  const arrayKeys = [
    'tasks',
    'habits',
    'goals',
    'icks',
    'moods',
    'expenses',
    'budgets',
    'bills',
    'diary',
    'visionCards',
    'focusSessions',
    'healthLogs',
  ];

  let recognizedArrays = 0;
  for (const key of arrayKeys) {
    if (parsed[key] !== undefined) {
      if (!Array.isArray(parsed[key])) {
        return { ok: false, error: `Backup field "${key}" must be an array.` };
      }
      if (parsed[key].length > 5000) {
        return { ok: false, error: `Backup field "${key}" exceeds maximum allowed items (5000).` };
      }
      recognizedArrays++;
    }
  }
  if (recognizedArrays === 0) {
    return {
      ok: false,
      error: 'This JSON does not look like a Life-OS backup (missing tasks/habits/diary arrays).',
    };
  }

  const clean = {};
  for (const key of arrayKeys) {
    if (Array.isArray(parsed[key])) {
      clean[key] = parsed[key];
    }
  }
  if (parsed.prefs && typeof parsed.prefs === 'object' && !Array.isArray(parsed.prefs)) {
    clean.prefs = parsed.prefs;
  }
  if (Array.isArray(parsed.customAlarms)) {
    clean.customAlarms = parsed.customAlarms.slice(0, 50);
  }
  if (Array.isArray(parsed.eveningWrapUps)) {
    clean.eveningWrapUps = parsed.eveningWrapUps.slice(0, 366);
  }
  if (
    parsed.morningBrief &&
    typeof parsed.morningBrief === 'object' &&
    !Array.isArray(parsed.morningBrief)
  ) {
    clean.morningBrief = parsed.morningBrief;
  }

  return {
    ok: true,
    data: clean,
    summary: {
      tasks: clean.tasks?.length || 0,
      habits: clean.habits?.length || 0,
      diary: clean.diary?.length || 0,
      expenses: clean.expenses?.length || 0,
      vision: clean.visionCards?.length || 0,
    },
  };
}
