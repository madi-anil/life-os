const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseUtcDateMs(dateStr) {
  if (typeof dateStr !== 'string' || !ISO_DATE_RE.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt.getTime();
}

function normalizeKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function computeCardUtilization(currentBalance, creditLimit) {
  const balance = Math.max(0, Number(currentBalance) || 0);
  const limit = Number(creditLimit) || 0;
  const utilizationPct = limit > 0 ? Number(((balance / limit) * 100).toFixed(1)) : 0;
  const status = utilizationPct > 70 ? 'high' : utilizationPct > 30 ? 'watch' : 'healthy';
  return { utilizationPct, status };
}

function simulatePayoff(startBalance, monthlyRate, monthlyEmi, maxMonths) {
  if (startBalance <= 0.005 || maxMonths <= 0) {
    return { months: 0, totalInterest: 0 };
  }
  let bal = startBalance;
  let totalInterest = 0;
  let months = 0;

  while (bal > 0.005 && months < maxMonths) {
    months += 1;
    const interest = monthlyRate > 0 ? bal * monthlyRate : 0;
    totalInterest += interest;
    if (monthlyEmi <= interest) {
      continue;
    }
    const principalPaid = Math.min(bal, monthlyEmi - interest);
    bal = Math.max(0, bal - principalPaid);
  }

  return {
    months,
    totalInterest: Number(totalInterest.toFixed(2)),
  };
}

export function computeEmiScheduleMetrics({
  principal,
  annualRatePct,
  tenureMonths,
  paidMonths = 0,
  emiAmount,
  extraPrepayment = 0,
} = {}) {
  const p = Math.max(0, Number(principal) || 0);
  const rate = Math.max(0, Number(annualRatePct) || 0);
  const tenure = Math.max(1, Math.floor(Number(tenureMonths) || 1));
  const paid = Math.min(tenure, Math.max(0, Math.floor(Number(paidMonths) || 0)));
  const remainingMonths = Math.max(0, tenure - paid);
  const progressPct = Number(((paid / tenure) * 100).toFixed(1));
  const emi = Math.max(0, Number(emiAmount) || 0);
  const extra = Math.max(0, Number(extraPrepayment) || 0);
  const monthlyRate = rate / 12 / 100;

  let balance = p;
  for (let i = 0; i < paid && balance > 0.005; i += 1) {
    if (monthlyRate === 0) {
      const principalPart = Math.min(balance, emi > 0 ? emi : p / tenure);
      balance = Math.max(0, balance - principalPart);
    } else {
      const interest = balance * monthlyRate;
      const principalPart = Math.max(0, Math.min(balance, emi - interest));
      balance = Math.max(0, balance - principalPart);
    }
  }

  const remainingPrincipal = paid >= tenure ? 0 : Number(balance.toFixed(2));
  const baseline = simulatePayoff(remainingPrincipal, monthlyRate, emi, remainingMonths);

  let interestSaved = 0;
  let monthsSaved = 0;
  if (extra > 0 && remainingPrincipal > 0) {
    const afterExtra = Math.max(0, Number((remainingPrincipal - extra).toFixed(2)));
    const prepaid = simulatePayoff(afterExtra, monthlyRate, emi, remainingMonths);
    interestSaved = Number(Math.max(0, baseline.totalInterest - prepaid.totalInterest).toFixed(2));
    monthsSaved = Math.max(0, baseline.months - prepaid.months);
  }

  return {
    paidMonths: paid,
    remainingMonths,
    progressPct,
    remainingPrincipal,
    remainingInterest: baseline.totalInterest,
    interestSaved,
    monthsSaved,
  };
}

export function computeSavingsGoalProgress({
  targetAmount,
  currentAmount = 0,
  monthlyContribution = 0,
  targetDate = null,
  todayISO = null,
} = {}) {
  const target = Math.max(0, Number(targetAmount) || 0);
  const current = Math.max(0, Number(currentAmount) || 0);
  const monthly = Math.max(0, Number(monthlyContribution) || 0);

  const remainingAmount = Number(Math.max(0, target - current).toFixed(2));
  const progressPct = target > 0 ? Number(Math.min(100, (current / target) * 100).toFixed(1)) : 0;
  const monthsToGoal =
    remainingAmount <= 0 ? 0 : monthly > 0 ? Math.ceil(remainingAmount / monthly) : null;

  let requiredMonthlyForTargetDate = null;
  const targetMs = parseUtcDateMs(targetDate);
  const todayMs = parseUtcDateMs(todayISO);
  if (targetMs !== null && todayMs !== null) {
    if (remainingAmount <= 0) {
      requiredMonthlyForTargetDate = 0;
    } else if (targetMs > todayMs) {
      const diffDays = (targetMs - todayMs) / 86_400_000;
      const monthsLeft = Math.max(1, Math.ceil(diffDays / 30.4375));
      requiredMonthlyForTargetDate = Number((remainingAmount / monthsLeft).toFixed(2));
    }
  }

  return {
    remainingAmount,
    progressPct,
    monthsToGoal,
    requiredMonthlyForTargetDate,
  };
}

export function detectSubscriptionCandidates(expenseRows = [], existingBillTitles = []) {
  const existingSet = new Set(
    (Array.isArray(existingBillTitles) ? existingBillTitles : [])
      .map((t) => normalizeKey(t))
      .filter(Boolean),
  );

  const grouped = new Map();

  for (const row of Array.isArray(expenseRows) ? expenseRows : []) {
    if (!row || row.entry_type === 'income') continue;
    const amount = Number(row.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const spentOn = String(row.spent_on || '').slice(0, 10);
    const ts = parseUtcDateMs(spentOn);
    if (ts === null) continue;

    const rawMerchant = row.merchant ? String(row.merchant).trim() : '';
    const rawTitle = row.title ? String(row.title).trim() : '';
    const key = normalizeKey(rawMerchant || rawTitle);
    const titleKey = normalizeKey(rawTitle);
    if (!key || existingSet.has(key) || (titleKey && existingSet.has(titleKey))) continue;

    const list = grouped.get(key) || [];
    list.push({
      title: rawTitle || rawMerchant,
      merchant: rawMerchant || null,
      category: row.category || 'Bills',
      amount,
      spentOn,
      ts,
    });
    grouped.set(key, list);
  }

  const candidates = [];

  for (const [key, items] of grouped.entries()) {
    items.sort((a, b) => a.ts - b.ts);
    const distinctMonths = new Set(items.map((item) => item.spentOn.slice(0, 7)));
    if (distinctMonths.size < 2 || items.length < 2) continue;

    const intervals = [];
    let validCadence = true;
    for (let i = 1; i < items.length; i += 1) {
      const gapDays = (items[i].ts - items[i - 1].ts) / 86_400_000;
      if (gapDays < 25 || gapDays > 35) {
        validCadence = false;
        break;
      }
      intervals.push(gapDays);
    }
    if (!validCadence || intervals.length === 0) continue;

    const avgIntervalDays = intervals.reduce((acc, v) => acc + v, 0) / intervals.length;
    if (avgIntervalDays < 26 || avgIntervalDays > 34) continue;

    const avgAmount = items.reduce((acc, item) => acc + item.amount, 0) / items.length;
    const withinTolerance = items.every(
      (item) => Math.abs(item.amount - avgAmount) / avgAmount <= 0.05,
    );
    if (!withinTolerance) continue;

    const averageAmount = Number(avgAmount.toFixed(2));
    const annualizedCost = Number((averageAmount * 12).toFixed(2));
    const last = items[items.length - 1];
    const suggestedDueDay = Math.min(31, Math.max(1, Number(last.spentOn.slice(8, 10)) || 1));

    candidates.push({
      key,
      title: last.title,
      merchant: last.merchant,
      category: last.category,
      averageAmount,
      annualizedCost,
      occurrences: items.length,
      avgIntervalDays: Number(avgIntervalDays.toFixed(1)),
      lastChargedOn: last.spentOn,
      suggestedDueDay,
    });
  }

  candidates.sort((a, b) => b.annualizedCost - a.annualizedCost || a.key.localeCompare(b.key));
  return candidates;
}
