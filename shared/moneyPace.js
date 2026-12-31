import { DEFAULT_TIMEZONE, isValidDateString, monthInTz, todayInTz } from './dates.js';

function toFiniteNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function round2(value) {
  return Number(toFiniteNumber(value, 0).toFixed(2));
}

function resolveTodayString(today) {
  if (typeof today === 'string' && isValidDateString(today)) {
    return today;
  }
  if (today instanceof Date && !Number.isNaN(today.getTime())) {
    return todayInTz(today, DEFAULT_TIMEZONE);
  }
  return todayInTz(new Date(), DEFAULT_TIMEZONE);
}

function resolveMonthString(month, fallbackMonth) {
  if (typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return month;
  }
  return fallbackMonth;
}

export function computeMoneyPace({
  month,
  today,
  totalSpent = 0,
  flexSpent = 0,
  flexBudget = 0,
  totalBudget = 0,
  incomeTotal = 0,
  weeklySpent = 0,
  weeklyCap = 0,
  rolloverCarryIn = 0,
} = {}) {
  const todayStr = resolveTodayString(today);
  const todayMonth = todayStr.slice(0, 7);
  const todayDay = Number(todayStr.slice(8, 10));
  const monthStr = resolveMonthString(month, todayMonth || monthInTz(new Date(), DEFAULT_TIMEZONE));

  const [y, m] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

  let elapsedDays;
  let remainingDaysIST;
  if (monthStr === todayMonth) {
    elapsedDays = Math.min(daysInMonth, Math.max(1, todayDay));
    remainingDaysIST = Math.max(1, daysInMonth - todayDay + 1);
  } else if (monthStr < todayMonth) {
    elapsedDays = daysInMonth;
    remainingDaysIST = 1;
  } else {
    elapsedDays = 0;
    remainingDaysIST = daysInMonth;
  }

  const spentNum = toFiniteNumber(totalSpent, 0);
  const flexSpentNum = toFiniteNumber(flexSpent, 0);
  const flexBudgetNum = toFiniteNumber(flexBudget, 0);
  const totalBudgetNum = toFiniteNumber(totalBudget, 0);
  const incomeNum = toFiniteNumber(incomeTotal, 0);
  const weeklySpentNum = toFiniteNumber(weeklySpent, 0);
  const weeklyCapNum = toFiniteNumber(weeklyCap, 0);
  const rolloverNum = toFiniteNumber(rolloverCarryIn, 0);

  const effectiveFlexBudget = round2(flexBudgetNum + rolloverNum);
  const availablePool =
    flexBudgetNum + rolloverNum <= 0 && totalBudgetNum > 0
      ? totalBudgetNum + rolloverNum - spentNum
      : effectiveFlexBudget - flexSpentNum;

  const dailySafeToSpend = round2(Math.max(0, availablePool) / remainingDaysIST);
  const projectedMonthEndBurn =
    elapsedDays > 0 ? round2((spentNum / elapsedDays) * daysInMonth) : round2(spentNum);
  const netCashflow = round2(incomeNum - spentNum);

  const weeklyRemaining = round2(weeklyCapNum - weeklySpentNum);
  const weeklyLeak = {
    weeklySpent: round2(weeklySpentNum),
    weeklyCap: round2(weeklyCapNum),
    remaining: weeklyRemaining,
    over: weeklyCapNum > 0 && weeklySpentNum > weeklyCapNum,
  };

  return {
    month: monthStr,
    daysInMonth,
    elapsedDays,
    remainingDaysIST,
    effectiveFlexBudget,
    rolloverCarryIn: round2(rolloverNum),
    dailySafeToSpend,
    projectedMonthEndBurn,
    netCashflow,
    weeklyLeak,
  };
}
