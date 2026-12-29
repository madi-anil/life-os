/**
 * 2027 Weighted Habit Scorecard (pure JS, zero dependencies).
 * Shared by client and server with deterministic calendar math (no spreadsheet formulas).
 */

export const TRACKER_DEFAULT_YEAR = 2027;

export const TRACKER_AREA_KEYS = Object.freeze(['mind', 'body', 'career', 'ai']);

const WEEKLY_AREA_KEYS = Object.freeze(['mind', 'body', 'career']);
const WEEKLY_WEIGHT_SUM = 0.2 + 0.2 + 0.5;
const GREEN_DAY_THRESHOLD = 5;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const DEFAULT_TRACKER_CONFIG = Object.freeze({
  mind: Object.freeze({
    key: 'mind',
    label: 'MIND',
    weight: 0.2,
    capped: true,
    color: '#E8928A',
    habits: Object.freeze([
      Object.freeze({ key: 'walk', label: '20-min Walk', weeklyTarget: 7 }),
      Object.freeze({ key: 'attention', label: 'Attention - Matiks', weeklyTarget: 7 }),
      Object.freeze({ key: 'reading', label: 'Reading', weeklyTarget: 7 }),
    ]),
  }),
  body: Object.freeze({
    key: 'body',
    label: 'BODY',
    weight: 0.2,
    capped: false,
    color: '#F6D26B',
    habits: Object.freeze([
      Object.freeze({ key: 'fitness', label: 'Fitness', weeklyTarget: 3 }),
      Object.freeze({ key: 'sleep', label: 'Sleep', weeklyTarget: 5 }),
      Object.freeze({ key: 'food', label: 'Food', weeklyTarget: 5 }),
    ]),
  }),
  career: Object.freeze({
    key: 'career',
    label: 'CAREER',
    weight: 0.5,
    capped: false,
    color: '#92D2A0',
    habits: Object.freeze([
      Object.freeze({ key: 'depth', label: 'Depth', weeklyTarget: 5 }),
      Object.freeze({ key: 'breadth', label: 'Breadth', weeklyTarget: 2 }),
    ]),
  }),
  ai: Object.freeze({
    key: 'ai',
    label: 'AI',
    weight: 0.1,
    capped: true,
    color: '#F4AC70',
    habits: Object.freeze([
      Object.freeze({ key: 'ai_tool', label: 'New AI tool added to arsenal', monthlyTarget: 1 }),
    ]),
  }),
});

function hasOwn(obj, key) {
  return obj !== null && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key);
}

function pad2(num) {
  return String(num).padStart(2, '0');
}

function formatDateISO(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function getDaysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function dayDiffInclusive(startISO, endISO) {
  const [sy, sm, sd] = startISO.split('-').map(Number);
  const [ey, em, ed] = endISO.split('-').map(Number);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000) + 1;
}

function normalizeYear(year) {
  const n = Number.parseInt(year, 10);
  return Number.isInteger(n) && n >= 2000 && n <= 2100 ? n : TRACKER_DEFAULT_YEAR;
}

function normalizeMonth(month) {
  const n = Number.parseInt(month, 10);
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : 1;
}

function clampIntTarget(value, min, max, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function sanitizeSafeHttpsUrl(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500 || /\s/.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? trimmed : '';
  } catch {
    return '';
  }
}

function findHabitOverride(habitsOverride, habitKey) {
  if (Array.isArray(habitsOverride)) {
    return habitsOverride.find((h) => h && typeof h === 'object' && h.key === habitKey) || null;
  }
  if (habitsOverride && typeof habitsOverride === 'object' && hasOwn(habitsOverride, habitKey)) {
    const candidate = habitsOverride[habitKey];
    return candidate && typeof candidate === 'object' ? candidate : null;
  }
  return null;
}

/**
 * Safely merges user config overrides into DEFAULT_TRACKER_CONFIG.
 * Clamps weeklyTarget to 1..7, monthlyTarget to 1..10, validates optional https URLs,
 * and preserves canonical weights summing to 1.0 (0.20 + 0.20 + 0.50 + 0.10).
 */
export function normalizeTrackerConfig(raw) {
  const rawObj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const src =
    rawObj.areas && typeof rawObj.areas === 'object' && !Array.isArray(rawObj.areas)
      ? rawObj.areas
      : rawObj;

  const normalized = {};
  for (const areaKey of TRACKER_AREA_KEYS) {
    const baseArea = DEFAULT_TRACKER_CONFIG[areaKey];
    const areaOverride = hasOwn(src, areaKey) && src[areaKey] && typeof src[areaKey] === 'object'
      ? src[areaKey]
      : {};
    const habitsOverride = areaOverride.habits;

    const habits = baseArea.habits.map((baseHabit) => {
      const ov = findHabitOverride(habitsOverride, baseHabit.key);
      const label =
        ov && typeof ov.label === 'string' && ov.label.trim().length > 0
          ? ov.label.trim().slice(0, 80)
          : baseHabit.label;
      const url = ov ? sanitizeSafeHttpsUrl(ov.url) : '';

      if (hasOwn(baseHabit, 'monthlyTarget')) {
        return {
          key: baseHabit.key,
          label,
          monthlyTarget: clampIntTarget(ov?.monthlyTarget, 1, 10, baseHabit.monthlyTarget),
          url,
        };
      }

      return {
        key: baseHabit.key,
        label,
        weeklyTarget: clampIntTarget(ov?.weeklyTarget, 1, 7, baseHabit.weeklyTarget),
        url,
      };
    });

    normalized[areaKey] = {
      key: baseArea.key,
      label: baseArea.label,
      weight: baseArea.weight,
      capped: baseArea.capped,
      color: baseArea.color,
      habits,
    };
  }

  return normalized;
}

/**
 * Returns fixed 7-day calendar blocks for a month:
 * [1..7], [8..14], [15..21], [22..28], and [29..daysInMonth] (omitted for 28-day Feb).
 */
export function getMonthWeekBlocks(year, month) {
  const y = normalizeYear(year);
  const m = normalizeMonth(month);
  const daysInMonth = getDaysInMonth(y, m);
  const blocks = [];

  let weekIndex = 1;
  for (let startDay = 1; startDay <= daysInMonth; startDay += 7) {
    const endDay = Math.min(startDay + 6, daysInMonth);
    const dayCount = endDay - startDay + 1;
    blocks.push({
      weekIndex,
      label: `Week ${weekIndex}`,
      startDay,
      endDay,
      dayCount,
      scaleFactor: dayCount / 7,
    });
    weekIndex += 1;
  }

  return blocks;
}

/**
 * Computes ratio of completed ticks to target, capped at 1.0 when `capped` is true.
 */
export function computeHabitRatio(ticksCount, target, capped) {
  if (!Number.isFinite(target) || target <= 0) return 0;
  const ticks = Number.isFinite(ticksCount) && ticksCount > 0 ? ticksCount : 0;
  const ratio = ticks / target;
  return capped ? Math.min(1, ratio) : ratio;
}

/**
 * Returns the scorecard grade label and tone for a percentage score.
 * Rounds `pct` once at entry so 100.4 -> 100 (TARGET ACHIEVED) and 100.5 -> 101 (OVERACHIEVER).
 */
export function getTrackerGrade({
  pct,
  isOverall = true,
  scope = 'month',
  hasStarted = true,
  hasEnded = false,
  totalTicks = 0,
  expectedRatio = 1,
} = {}) {
  if (scope === 'week' && !hasStarted) {
    return { key: 'not_started', label: 'NOT STARTED', tone: 'neutral' };
  }
  if (scope === 'week' && hasEnded && totalTicks === 0) {
    return { key: 'missed', label: 'YOU MISSED THE WEEK', tone: 'danger' };
  }

  const roundedPct = Number.isFinite(pct) ? Math.round(pct) : 0;
  if (roundedPct >= 150) {
    return { key: 'superhuman', label: 'SUPERHUMAN', tone: 'gold' };
  }
  if (roundedPct >= 101) {
    return { key: 'overachiever', label: 'OVERACHIEVER', tone: 'blue' };
  }
  if (roundedPct === 100) {
    return { key: 'target_achieved', label: 'TARGET ACHIEVED', tone: 'green' };
  }
  if (roundedPct >= 75) {
    return { key: 'strong', label: 'STRONG', tone: 'sky' };
  }

  const safeExpected = Number.isFinite(expectedRatio) ? expectedRatio : 1;
  if (roundedPct > 0 && roundedPct >= 50 * Math.max(0.01, safeExpected)) {
    return { key: 'on_track', label: 'ON TRACK', tone: 'amber' };
  }

  return {
    key: 'behind',
    label: isOverall ? 'YOU NEED TO WORK HARD' : 'YOU NEED TO WORK ON THIS',
    tone: 'danger',
  };
}

/**
 * Checks whether a habit is ticked on `dateISO`.
 * Canonical shape: entriesByDate[dateISO][areaKey][habitKey] === true.
 * Also supports flat entriesByDate[dateISO][`${areaKey}:${habitKey}`] and entriesByDate[dateISO][habitKey].
 */
function isHabitDone(entriesByDate, dateISO, areaKey, habitKey) {
  if (!entriesByDate || typeof entriesByDate !== 'object') return false;
  if (!hasOwn(entriesByDate, dateISO)) return false;
  const day = entriesByDate[dateISO];
  if (!day || typeof day !== 'object') return false;

  const composite = `${areaKey}:${habitKey}`;
  if (hasOwn(day, composite)) return Boolean(day[composite]);
  if (hasOwn(day, areaKey) && day[areaKey] && typeof day[areaKey] === 'object') {
    return hasOwn(day[areaKey], habitKey) && Boolean(day[areaKey][habitKey]);
  }
  if (hasOwn(day, habitKey)) return Boolean(day[habitKey]);
  return false;
}

/**
 * Computes score details for one fixed week block across Mind (20/90) + Body (20/90) + Career (50/90).
 */
export function computeWeekScore({ year, month, weekBlock, entriesByDate, config, todayISO }) {
  const y = normalizeYear(year);
  const m = normalizeMonth(month);
  const cfg = normalizeTrackerConfig(config);

  const startISO = formatDateISO(y, m, weekBlock.startDay);
  const endISO = formatDateISO(y, m, weekBlock.endDay);

  let hasStarted = true;
  let hasEnded = false;
  let expectedRatio = 1;

  if (isIsoDate(todayISO)) {
    hasStarted = startISO <= todayISO;
    hasEnded = endISO < todayISO;
    if (!hasStarted) {
      expectedRatio = 0;
    } else if (hasEnded) {
      expectedRatio = 1;
    } else {
      expectedRatio = Math.max(
        0,
        Math.min(1, dayDiffInclusive(startISO, todayISO) / weekBlock.dayCount),
      );
    }
  }

  let totalTicks = 0;
  let weightedRatioSum = 0;
  const areaDetails = {};

  for (const areaKey of WEEKLY_AREA_KEYS) {
    const areaCfg = cfg[areaKey];
    let areaTicks = 0;
    let areaTarget = 0;
    let habitRatioSum = 0;

    const habits = areaCfg.habits.map((habit) => {
      let ticks = 0;
      for (let day = weekBlock.startDay; day <= weekBlock.endDay; day += 1) {
        if (isHabitDone(entriesByDate, formatDateISO(y, m, day), areaKey, habit.key)) {
          ticks += 1;
        }
      }
      const target = habit.weeklyTarget * weekBlock.scaleFactor;
      const ratio = computeHabitRatio(ticks, target, areaCfg.capped);

      areaTicks += ticks;
      areaTarget += target;
      habitRatioSum += ratio;

      return {
        key: habit.key,
        label: habit.label,
        url: habit.url,
        weeklyTarget: habit.weeklyTarget,
        ticks,
        target,
        ratio,
        pct: Math.round(ratio * 100),
      };
    });

    const areaRatio = habits.length > 0 ? habitRatioSum / habits.length : 0;
    const areaPct = Math.round(areaRatio * 100);
    totalTicks += areaTicks;
    weightedRatioSum += areaRatio * areaCfg.weight;

    areaDetails[areaKey] = {
      key: areaCfg.key,
      label: areaCfg.label,
      weight: areaCfg.weight,
      capped: areaCfg.capped,
      color: areaCfg.color,
      ticks: areaTicks,
      target: areaTarget,
      ratio: areaRatio,
      pct: areaPct,
      grade: getTrackerGrade({
        pct: areaPct,
        isOverall: false,
        scope: 'week',
        hasStarted,
        hasEnded,
        totalTicks: areaTicks,
        expectedRatio,
      }),
      habits,
    };
  }

  const normalizedRatio = WEEKLY_WEIGHT_SUM > 0 ? weightedRatioSum / WEEKLY_WEIGHT_SUM : 0;
  const pct = Math.round(normalizedRatio * 100);
  const grade = getTrackerGrade({
    pct,
    isOverall: true,
    scope: 'week',
    hasStarted,
    hasEnded,
    totalTicks,
    expectedRatio,
  });

  return {
    weekIndex: weekBlock.weekIndex,
    label: weekBlock.label,
    startDay: weekBlock.startDay,
    endDay: weekBlock.endDay,
    startISO,
    endISO,
    dayCount: weekBlock.dayCount,
    scaleFactor: weekBlock.scaleFactor,
    hasStarted,
    hasEnded,
    expectedRatio,
    totalTicks,
    pct,
    areaScores: {
      mind: areaDetails.mind.pct,
      body: areaDetails.body.pct,
      career: areaDetails.career.pct,
    },
    areas: areaDetails,
    grade,
  };
}

/**
 * Computes full monthly scorecard including 4 weighted areas, fixed week blocks,
 * daily green pulse (5+ Mind/Body/Career habits), and green streaks up to `todayISO`.
 */
export function computeMonthScore({ year, month, entriesByDate, config, todayISO }) {
  const y = normalizeYear(year);
  const m = normalizeMonth(month);
  const cfg = normalizeTrackerConfig(config);
  const daysInMonth = getDaysInMonth(y, m);
  const monthStartISO = formatDateISO(y, m, 1);
  const monthEndISO = formatDateISO(y, m, daysInMonth);
  const hasToday = isIsoDate(todayISO);

  let expectedRatio = 1;
  if (hasToday) {
    if (monthEndISO < todayISO) {
      expectedRatio = 1;
    } else if (monthStartISO > todayISO) {
      expectedRatio = 0;
    } else {
      const elapsedDays = Math.max(0, Math.min(daysInMonth, Number(todayISO.slice(8, 10))));
      expectedRatio = elapsedDays / daysInMonth;
    }
  }

  const areas = {};
  let overallRatio = 0;
  let totalTicks = 0;

  for (const areaKey of TRACKER_AREA_KEYS) {
    const areaCfg = cfg[areaKey];
    let areaTicks = 0;
    let areaTarget = 0;
    let habitRatioSum = 0;

    const habits = areaCfg.habits.map((habit) => {
      let ticks = 0;
      for (let day = 1; day <= daysInMonth; day += 1) {
        if (isHabitDone(entriesByDate, formatDateISO(y, m, day), areaKey, habit.key)) {
          ticks += 1;
        }
      }

      const isMonthly = areaKey === 'ai';
      const target = isMonthly ? habit.monthlyTarget : habit.weeklyTarget * (daysInMonth / 7);
      const ratio = computeHabitRatio(ticks, target, areaCfg.capped);

      areaTicks += ticks;
      areaTarget += target;
      habitRatioSum += ratio;

      return {
        key: habit.key,
        label: habit.label,
        url: habit.url,
        ...(isMonthly
          ? { monthlyTarget: habit.monthlyTarget }
          : { weeklyTarget: habit.weeklyTarget }),
        ticks,
        target,
        ratio,
        pct: Math.round(ratio * 100),
      };
    });

    const areaRatio = habits.length > 0 ? habitRatioSum / habits.length : 0;
    const areaPct = Math.round(areaRatio * 100);
    totalTicks += areaTicks;
    overallRatio += areaRatio * areaCfg.weight;

    areas[areaKey] = {
      key: areaCfg.key,
      label: areaCfg.label,
      weight: areaCfg.weight,
      capped: areaCfg.capped,
      color: areaCfg.color,
      ticks: areaTicks,
      target: areaTarget,
      ratio: areaRatio,
      pct: areaPct,
      grade: getTrackerGrade({
        pct: areaPct,
        isOverall: false,
        scope: 'month',
        expectedRatio,
      }),
      habits,
    };
  }

  const overallPct = Math.round(overallRatio * 100);
  const overallGrade = getTrackerGrade({
    pct: overallPct,
    isOverall: true,
    scope: 'month',
    expectedRatio,
  });

  const weeks = getMonthWeekBlocks(y, m).map((weekBlock) =>
    computeWeekScore({ year: y, month: m, weekBlock, entriesByDate, config: cfg, todayISO }),
  );

  const dailyPulse = [];
  let longestGreenStreak = 0;
  let runningStreak = 0;

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateISO = formatDateISO(y, m, day);
    let count = 0;
    for (const areaKey of WEEKLY_AREA_KEYS) {
      for (const habit of cfg[areaKey].habits) {
        if (isHabitDone(entriesByDate, dateISO, areaKey, habit.key)) {
          count += 1;
        }
      }
    }
    const isGreen = count >= GREEN_DAY_THRESHOLD;
    dailyPulse.push({ day, dateISO, count, isGreen });

    if (isGreen) {
      runningStreak += 1;
      if (runningStreak > longestGreenStreak) longestGreenStreak = runningStreak;
    } else {
      runningStreak = 0;
    }
  }

  let currentGreenStreak = 0;
  let cutoffIdx = daysInMonth - 1;
  if (hasToday) {
    if (monthStartISO > todayISO) {
      cutoffIdx = -1;
    } else if (monthEndISO >= todayISO) {
      cutoffIdx = Number(todayISO.slice(8, 10)) - 1;
    }
  }
  for (let i = cutoffIdx; i >= 0; i -= 1) {
    if (dailyPulse[i].isGreen) {
      currentGreenStreak += 1;
    } else {
      break;
    }
  }

  return {
    year: y,
    month: m,
    daysInMonth,
    expectedRatio,
    totalTicks,
    overallPct,
    overallGrade,
    areas,
    weeks,
    dailyPulse,
    longestGreenStreak,
    currentGreenStreak,
  };
}

/**
 * Computes all 12 months plus yearly averages and grades for the given year.
 */
export function computeYearScore({ year, entriesByDate, config, todayISO }) {
  const y = normalizeYear(year);
  const cfg = normalizeTrackerConfig(config);
  const totalDays = isLeapYear(y) ? 366 : 365;
  const yearStartISO = `${y}-01-01`;
  const yearEndISO = `${y}-12-31`;

  let expectedRatio = 1;
  if (isIsoDate(todayISO)) {
    if (yearEndISO < todayISO) {
      expectedRatio = 1;
    } else if (yearStartISO > todayISO) {
      expectedRatio = 0;
    } else {
      expectedRatio = Math.max(0, Math.min(1, dayDiffInclusive(yearStartISO, todayISO) / totalDays));
    }
  }

  const months = [];
  for (let month = 1; month <= 12; month += 1) {
    months.push(computeMonthScore({ year: y, month, entriesByDate, config: cfg, todayISO }));
  }

  const overallPct = Math.round(months.reduce((sum, m) => sum + m.overallPct, 0) / 12);
  const overallGrade = getTrackerGrade({
    pct: overallPct,
    isOverall: true,
    scope: 'year',
    expectedRatio,
  });

  const areaAverages = {};
  const areas = {};

  for (const areaKey of TRACKER_AREA_KEYS) {
    const areaCfg = cfg[areaKey];
    const avgPct = Math.round(months.reduce((sum, m) => sum + m.areas[areaKey].pct, 0) / 12);
    const grade = getTrackerGrade({
      pct: avgPct,
      isOverall: false,
      scope: 'year',
      expectedRatio,
    });

    areaAverages[areaKey] = avgPct;
    areas[areaKey] = {
      key: areaCfg.key,
      label: areaCfg.label,
      weight: areaCfg.weight,
      capped: areaCfg.capped,
      color: areaCfg.color,
      pct: avgPct,
      grade,
    };
  }

  return {
    year: y,
    totalDays,
    expectedRatio,
    overallPct,
    overallGrade,
    areaAverages,
    areas,
    months,
  };
}
