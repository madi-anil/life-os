export const NEW_REGIME_STANDARD_DEDUCTION = 75000;
export const NEW_REGIME_87A_LIMIT = 1200000;
export const NEW_REGIME_87A_MAX_REBATE = 60000;

export const OLD_REGIME_STANDARD_DEDUCTION = 50000;
export const OLD_REGIME_87A_LIMIT = 500000;
export const OLD_REGIME_87A_MAX_REBATE = 12500;

export const OLD_REGIME_CAPS = Object.freeze({
  section80C: 150000,
  homeLoan24b: 200000,
});

export const OLD_REGIME_AGE_EXEMPTIONS = Object.freeze({
  standard: 250000,
  senior: 300000,
  super_senior: 500000,
});

export const NEW_REGIME_SLABS = Object.freeze([
  Object.freeze({ from: 0, to: 400000, rate: 0 }),
  Object.freeze({ from: 400000, to: 800000, rate: 0.05 }),
  Object.freeze({ from: 800000, to: 1200000, rate: 0.1 }),
  Object.freeze({ from: 1200000, to: 1600000, rate: 0.15 }),
  Object.freeze({ from: 1600000, to: 2000000, rate: 0.2 }),
  Object.freeze({ from: 2000000, to: 2400000, rate: 0.25 }),
  Object.freeze({ from: 2400000, to: null, rate: 0.3 }),
]);

const NEW_SURCHARGE_TIERS = [
  { threshold: 5000000, rate: 0.1 },
  { threshold: 10000000, rate: 0.15 },
  { threshold: 20000000, rate: 0.25 },
];

const OLD_SURCHARGE_TIERS = [
  { threshold: 5000000, rate: 0.1 },
  { threshold: 10000000, rate: 0.15 },
  { threshold: 20000000, rate: 0.25 },
  { threshold: 50000000, rate: 0.37 },
];

export const CESS_RATE = 0.04;
export const FD_RD_TDS_RATE = 0.1;
export const FD_RD_TDS_THRESHOLDS = Object.freeze({
  standard: 40000,
  senior: 50000,
});

function nonNegativeNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return num;
}

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function computeProgressiveSlabs(taxableIncome, slabs) {
  let slabTax = 0;
  const breakdown = [];

  for (const slab of slabs) {
    const from = slab.from;
    const to = slab.to ?? Infinity;
    const width =
      to === Infinity
        ? Math.max(0, taxableIncome - from)
        : Math.max(0, Math.min(taxableIncome, to) - from);
    const tax = width * slab.rate;
    slabTax += tax;
    breakdown.push({
      from,
      to: slab.to ?? null,
      ratePct: slab.rate * 100,
      taxableInSlab: round2(width),
      tax: round2(tax),
    });
  }

  return { slabTax, breakdown };
}

function computeSurchargeWithMarginalRelief(
  taxableIncome,
  taxAfterRebate,
  computeSlabTaxAt,
  tiers,
) {
  if (taxAfterRebate <= 0) {
    return { surcharge: 0, surchargeRatePct: 0, surchargeMarginalRelief: 0 };
  }

  let activeIndex = -1;
  for (let i = 0; i < tiers.length; i += 1) {
    if (taxableIncome > tiers[i].threshold) {
      activeIndex = i;
    }
  }

  if (activeIndex < 0) {
    return { surcharge: 0, surchargeRatePct: 0, surchargeMarginalRelief: 0 };
  }

  const tier = tiers[activeIndex];
  const prevRate = activeIndex > 0 ? tiers[activeIndex - 1].rate : 0;
  const rawSurcharge = taxAfterRebate * tier.rate;
  const unrelievedTotal = taxAfterRebate + rawSurcharge;

  const baseAtThreshold = computeSlabTaxAt(tier.threshold);
  const taxPlusSurchargeAtThreshold = baseAtThreshold * (1 + prevRate);
  const maxAllowedTotal = taxPlusSurchargeAtThreshold + (taxableIncome - tier.threshold);

  const relievedTotal = Math.min(unrelievedTotal, maxAllowedTotal);
  const surcharge = Math.max(0, relievedTotal - taxAfterRebate);
  const surchargeMarginalRelief = Math.max(0, unrelievedTotal - relievedTotal);

  return {
    surcharge,
    surchargeRatePct: tier.rate * 100,
    surchargeMarginalRelief,
  };
}

function buildOldRegimeSlabs(exemptionLimit) {
  if (exemptionLimit >= 500000) {
    return [
      { from: 0, to: 500000, rate: 0 },
      { from: 500000, to: 1000000, rate: 0.2 },
      { from: 1000000, to: null, rate: 0.3 },
    ];
  }
  return [
    { from: 0, to: exemptionLimit, rate: 0 },
    { from: exemptionLimit, to: 500000, rate: 0.05 },
    { from: 500000, to: 1000000, rate: 0.2 },
    { from: 1000000, to: null, rate: 0.3 },
  ];
}

export function calculateNewRegimeTax({ grossIncome = 0, salaried = true } = {}) {
  const gross = nonNegativeNumber(grossIncome);
  const isSalaried = Boolean(salaried);
  const standardDeduction = isSalaried ? NEW_REGIME_STANDARD_DEDUCTION : 0;
  const taxableIncome = Math.max(0, gross - standardDeduction);

  const { slabTax, breakdown } = computeProgressiveSlabs(taxableIncome, NEW_REGIME_SLABS);

  let rebate87A = 0;
  let marginalRelief = 0;
  let taxAfterRebate;

  if (taxableIncome <= NEW_REGIME_87A_LIMIT) {
    rebate87A = Math.min(slabTax, NEW_REGIME_87A_MAX_REBATE);
    taxAfterRebate = Math.max(0, slabTax - rebate87A);
  } else {
    taxAfterRebate = Math.min(slabTax, taxableIncome - NEW_REGIME_87A_LIMIT);
    marginalRelief = Math.max(0, slabTax - taxAfterRebate);
  }

  const { surcharge, surchargeRatePct, surchargeMarginalRelief } =
    computeSurchargeWithMarginalRelief(
      taxableIncome,
      taxAfterRebate,
      (threshold) => computeProgressiveSlabs(threshold, NEW_REGIME_SLABS).slabTax,
      NEW_SURCHARGE_TIERS,
    );

  const cess = (taxAfterRebate + surcharge) * CESS_RATE;
  const totalTax = Math.round(taxAfterRebate + surcharge + cess);
  const effectiveRatePct = gross > 0 ? round2((totalTax / gross) * 100) : 0;

  return {
    regime: 'new',
    grossIncome: round2(gross),
    salaried: isSalaried,
    standardDeduction,
    taxableIncome: round2(taxableIncome),
    slabTax: round2(slabTax),
    rebate87A: round2(rebate87A),
    marginalRelief: round2(marginalRelief),
    taxAfterRebate: round2(taxAfterRebate),
    surcharge: round2(surcharge),
    surchargeRatePct,
    surchargeMarginalRelief: round2(surchargeMarginalRelief),
    cess: round2(cess),
    totalTax,
    effectiveRatePct,
    slabs: breakdown,
  };
}

export function calculateOldRegimeTax({
  grossIncome = 0,
  salaried = true,
  ageGroup = 'standard',
  section80C = 0,
  section80D = 0,
  hra = 0,
  homeLoan24b = 0,
  otherDeductions = 0,
} = {}) {
  const gross = nonNegativeNumber(grossIncome);
  const isSalaried = Boolean(salaried);
  const standardDeduction = isSalaried ? OLD_REGIME_STANDARD_DEDUCTION : 0;
  const normalizedAgeGroup = Object.hasOwn(OLD_REGIME_AGE_EXEMPTIONS, ageGroup)
    ? ageGroup
    : 'standard';
  const exemptionLimit = OLD_REGIME_AGE_EXEMPTIONS[normalizedAgeGroup];

  const capped80C = Math.min(OLD_REGIME_CAPS.section80C, nonNegativeNumber(section80C));
  const capped80D = nonNegativeNumber(section80D);
  const cappedHra = nonNegativeNumber(hra);
  const capped24b = Math.min(OLD_REGIME_CAPS.homeLoan24b, nonNegativeNumber(homeLoan24b));
  const cappedOther = nonNegativeNumber(otherDeductions);

  const chapter6aTotal = capped80C + capped80D + cappedHra + capped24b + cappedOther;
  const totalDeductions = standardDeduction + chapter6aTotal;
  const taxableIncome = Math.max(0, gross - totalDeductions);

  const slabs = buildOldRegimeSlabs(exemptionLimit);
  const { slabTax, breakdown } = computeProgressiveSlabs(taxableIncome, slabs);

  const rebate87A =
    taxableIncome <= OLD_REGIME_87A_LIMIT ? Math.min(slabTax, OLD_REGIME_87A_MAX_REBATE) : 0;
  const taxAfterRebate = Math.max(0, slabTax - rebate87A);

  const { surcharge, surchargeRatePct, surchargeMarginalRelief } =
    computeSurchargeWithMarginalRelief(
      taxableIncome,
      taxAfterRebate,
      (threshold) => computeProgressiveSlabs(threshold, slabs).slabTax,
      OLD_SURCHARGE_TIERS,
    );

  const cess = (taxAfterRebate + surcharge) * CESS_RATE;
  const totalTax = Math.round(taxAfterRebate + surcharge + cess);
  const effectiveRatePct = gross > 0 ? round2((totalTax / gross) * 100) : 0;

  return {
    regime: 'old',
    grossIncome: round2(gross),
    salaried: isSalaried,
    ageGroup: normalizedAgeGroup,
    exemptionLimit,
    standardDeduction,
    deductions: {
      section80C: round2(capped80C),
      section80D: round2(capped80D),
      hra: round2(cappedHra),
      homeLoan24b: round2(capped24b),
      otherDeductions: round2(cappedOther),
      chapter6aTotal: round2(chapter6aTotal),
      totalDeductions: round2(totalDeductions),
    },
    taxableIncome: round2(taxableIncome),
    slabTax: round2(slabTax),
    rebate87A: round2(rebate87A),
    taxAfterRebate: round2(taxAfterRebate),
    surcharge: round2(surcharge),
    surchargeRatePct,
    surchargeMarginalRelief: round2(surchargeMarginalRelief),
    cess: round2(cess),
    totalTax,
    effectiveRatePct,
    slabs: breakdown,
  };
}

export function compareTaxRegimes(input = {}) {
  const gross = nonNegativeNumber(input.grossIncome);
  const salaried = input.salaried ?? true;
  const ageGroup = input.ageGroup ?? 'standard';

  const newRegime = calculateNewRegimeTax({ grossIncome: gross, salaried });
  const oldRegime = calculateOldRegimeTax({ ...input, grossIncome: gross, salaried, ageGroup });

  let recommended = 'tie';
  if (newRegime.totalTax < oldRegime.totalTax) {
    recommended = 'new';
  } else if (oldRegime.totalTax < newRegime.totalTax) {
    recommended = 'old';
  }

  const savingsInr = Math.abs(newRegime.totalTax - oldRegime.totalTax);

  const oldStd = salaried ? OLD_REGIME_STANDARD_DEDUCTION : 0;
  const maxAvailable = Math.max(0, Math.ceil(gross - oldStd));

  let breakEvenExtraDeductions = 0;
  const zeroDedOld = calculateOldRegimeTax({
    grossIncome: gross,
    salaried,
    ageGroup,
    otherDeductions: 0,
  });

  if (zeroDedOld.totalTax > newRegime.totalTax && maxAvailable > 0) {
    let lo = 0;
    let hi = maxAvailable;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const candidate = calculateOldRegimeTax({
        grossIncome: gross,
        salaried,
        ageGroup,
        otherDeductions: mid,
      });
      if (candidate.totalTax <= newRegime.totalTax) {
        hi = mid;
      } else {
        lo = mid + 1;
      }
    }
    breakEvenExtraDeductions = lo;
  }

  const additionalDeductionsNeeded = Math.max(
    0,
    round2(breakEvenExtraDeductions - oldRegime.deductions.chapter6aTotal),
  );

  return {
    newRegime,
    oldRegime,
    recommended,
    savingsInr,
    breakEvenExtraDeductions,
    additionalDeductionsNeeded,
  };
}

export function calculateFD({
  principal = 0,
  annualRatePct = 0,
  tenureMonths = 0,
  seniorCitizen = false,
  includeTds = false,
} = {}) {
  const p = nonNegativeNumber(principal);
  const ratePct = nonNegativeNumber(annualRatePct);
  const months = nonNegativeNumber(tenureMonths);
  const t = months / 12;
  const r = ratePct / 100;

  const rawMaturity = p * Math.pow(1 + r / 4, 4 * t);
  const rawInterest = Math.max(0, rawMaturity - p);
  const annualizedInterest = t > 0 ? rawInterest / t : 0;
  const tdsThreshold = seniorCitizen ? FD_RD_TDS_THRESHOLDS.senior : FD_RD_TDS_THRESHOLDS.standard;
  const tdsApplicable = Boolean(includeTds) && annualizedInterest > tdsThreshold;
  const rawTds = tdsApplicable ? rawInterest * FD_RD_TDS_RATE : 0;

  return {
    principal: round2(p),
    annualRatePct: round2(ratePct),
    tenureMonths: round2(months),
    seniorCitizen: Boolean(seniorCitizen),
    includeTds: Boolean(includeTds),
    maturityAmount: round2(rawMaturity),
    interestEarned: round2(rawInterest),
    annualizedInterest: round2(annualizedInterest),
    tdsThreshold,
    tdsApplicable,
    tdsAmount: round2(rawTds),
    netMaturityAmount: round2(rawMaturity - rawTds),
    netInterestEarned: round2(rawInterest - rawTds),
  };
}

export function calculateRD({
  monthlyDeposit = 0,
  annualRatePct = 0,
  tenureMonths = 0,
  seniorCitizen = false,
  includeTds = false,
} = {}) {
  const deposit = nonNegativeNumber(monthlyDeposit);
  const ratePct = nonNegativeNumber(annualRatePct);
  const months = Math.floor(nonNegativeNumber(tenureMonths));
  const r = ratePct / 100;

  let rawMaturity = 0;
  for (let k = 1; k <= months; k += 1) {
    rawMaturity += deposit * Math.pow(1 + r / 4, 4 * (k / 12));
  }

  const totalDeposited = deposit * months;
  const rawInterest = Math.max(0, rawMaturity - totalDeposited);
  const t = months / 12;
  const annualizedInterest = t > 0 ? rawInterest / t : 0;
  const tdsThreshold = seniorCitizen ? FD_RD_TDS_THRESHOLDS.senior : FD_RD_TDS_THRESHOLDS.standard;
  const tdsApplicable = Boolean(includeTds) && annualizedInterest > tdsThreshold;
  const rawTds = tdsApplicable ? rawInterest * FD_RD_TDS_RATE : 0;

  return {
    monthlyDeposit: round2(deposit),
    annualRatePct: round2(ratePct),
    tenureMonths: months,
    seniorCitizen: Boolean(seniorCitizen),
    includeTds: Boolean(includeTds),
    totalDeposited: round2(totalDeposited),
    maturityAmount: round2(rawMaturity),
    interestEarned: round2(rawInterest),
    annualizedInterest: round2(annualizedInterest),
    tdsThreshold,
    tdsApplicable,
    tdsAmount: round2(rawTds),
    netMaturityAmount: round2(rawMaturity - rawTds),
    netInterestEarned: round2(rawInterest - rawTds),
  };
}
