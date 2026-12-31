import { describe, expect, it } from 'vitest';
import {
  NEW_REGIME_STANDARD_DEDUCTION,
  OLD_REGIME_CAPS,
  OLD_REGIME_STANDARD_DEDUCTION,
  calculateFD,
  calculateNewRegimeTax,
  calculateOldRegimeTax,
  calculateRD,
  compareTaxRegimes,
} from '@life-os/shared';

describe('shared/indiaCalculators (FY 2026-27 / AY 2027-28)', () => {
  describe('calculateNewRegimeTax', () => {
    it.each([
      {
        grossIncome: 1275000,
        salaried: true,
        expectedTaxable: 1200000,
        expectedSlabTax: 60000,
        expectedRebate: 60000,
        expectedTaxAfterRebate: 0,
        expectedCess: 0,
        expectedTotalTax: 0,
      },
      {
        grossIncome: 1500000,
        salaried: true,
        expectedTaxable: 1425000,
        expectedSlabTax: 93750,
        expectedRebate: 0,
        expectedTaxAfterRebate: 93750,
        expectedCess: 3750,
        expectedTotalTax: 97500,
      },
      {
        grossIncome: 2000000,
        salaried: true,
        expectedTaxable: 1925000,
        expectedSlabTax: 185000,
        expectedRebate: 0,
        expectedTaxAfterRebate: 185000,
        expectedCess: 7400,
        expectedTotalTax: 192400,
      },
    ])(
      'computes mandatory FY 2026-27 salaried vector for ₹$grossIncome -> totalTax ₹$expectedTotalTax',
      ({
        grossIncome,
        salaried,
        expectedTaxable,
        expectedSlabTax,
        expectedRebate,
        expectedTaxAfterRebate,
        expectedCess,
        expectedTotalTax,
      }) => {
        const result = calculateNewRegimeTax({ grossIncome, salaried });
        expect(result.regime).toBe('new');
        expect(result.standardDeduction).toBe(NEW_REGIME_STANDARD_DEDUCTION);
        expect(result.taxableIncome).toBe(expectedTaxable);
        expect(result.slabTax).toBe(expectedSlabTax);
        expect(result.rebate87A).toBe(expectedRebate);
        expect(result.taxAfterRebate).toBe(expectedTaxAfterRebate);
        expect(result.cess).toBe(expectedCess);
        expect(result.totalTax).toBe(expectedTotalTax);
      },
    );

    it('applies marginal relief just above ₹12L taxable income', () => {
      // Gross ₹12,85,000 salaried -> taxable ₹12,10,000
      // Unrelieved slab tax = 60,000 + 10,000 * 15% = 61,500
      // Marginal relief caps tax before cess at ₹10,000 (excess over ₹12L)
      const result = calculateNewRegimeTax({ grossIncome: 1285000, salaried: true });

      expect(result.taxableIncome).toBe(1210000);
      expect(result.slabTax).toBe(61500);
      expect(result.rebate87A).toBe(0);
      expect(result.taxAfterRebate).toBe(10000);
      expect(result.marginalRelief).toBe(51500);
      expect(result.cess).toBe(400);
      expect(result.totalTax).toBe(10400);
    });

    it('stops applying marginal relief once slab tax is below excess over ₹12L', () => {
      const result = calculateNewRegimeTax({ grossIncome: 1350000, salaried: true });
      // Taxable = 12,75,000 -> slabTax = 60,000 + 75,000 * 0.15 = 71,250 < 75,000
      expect(result.taxableIncome).toBe(1275000);
      expect(result.slabTax).toBe(71250);
      expect(result.marginalRelief).toBe(0);
      expect(result.taxAfterRebate).toBe(71250);
      expect(result.totalTax).toBe(74100);
    });

    it('handles non-salaried and zero/invalid inputs safely', () => {
      expect(calculateNewRegimeTax({ grossIncome: 1200000, salaried: false }).totalTax).toBe(0);
      expect(calculateNewRegimeTax({ grossIncome: 1210000, salaried: false }).taxAfterRebate).toBe(
        10000,
      );
      expect(calculateNewRegimeTax({ grossIncome: -50000, salaried: true }).totalTax).toBe(0);
      expect(calculateNewRegimeTax().totalTax).toBe(0);
    });
  });

  describe('calculateOldRegimeTax', () => {
    it('applies ₹50,000 standard deduction and caps 80C at ₹1,50,000 and 24(b) at ₹2,00,000', () => {
      const salaried = calculateOldRegimeTax({
        grossIncome: 1500000,
        salaried: true,
        section80C: 300000,
        homeLoan24b: 350000,
        section80D: 25000,
        hra: 100000,
      });

      expect(salaried.standardDeduction).toBe(OLD_REGIME_STANDARD_DEDUCTION);
      expect(salaried.deductions.section80C).toBe(OLD_REGIME_CAPS.section80C);
      expect(salaried.deductions.homeLoan24b).toBe(OLD_REGIME_CAPS.homeLoan24b);
      expect(salaried.deductions.chapter6aTotal).toBe(475000);
      expect(salaried.deductions.totalDeductions).toBe(525000);
      expect(salaried.taxableIncome).toBe(975000);
      // 0-2.5L: 0, 2.5L-5L: 12,500, 5L-9.75L: 4,75,000 * 20% = 95,000 => 1,07,500 + 4% cess
      expect(salaried.slabTax).toBe(107500);
      expect(salaried.rebate87A).toBe(0);
      expect(salaried.totalTax).toBe(111800);

      const nonSalaried = calculateOldRegimeTax({
        grossIncome: 1000000,
        salaried: false,
        section80C: 150000,
      });
      expect(nonSalaried.standardDeduction).toBe(0);
      expect(nonSalaried.taxableIncome).toBe(850000);
    });

    it.each([
      {
        ageGroup: 'standard',
        grossIncome: 550000,
        expectedExemption: 250000,
        expectedSlabTax: 12500,
        expectedRebate: 12500,
        expectedTotalTax: 0,
      },
      {
        ageGroup: 'senior',
        grossIncome: 550000,
        expectedExemption: 300000,
        expectedSlabTax: 10000,
        expectedRebate: 10000,
        expectedTotalTax: 0,
      },
      {
        ageGroup: 'super_senior',
        grossIncome: 550000,
        expectedExemption: 500000,
        expectedSlabTax: 0,
        expectedRebate: 0,
        expectedTotalTax: 0,
      },
      {
        ageGroup: 'senior',
        grossIncome: 850000,
        expectedExemption: 300000,
        // taxable 8,00,000: 3L-5L (10,000) + 5L-8L (60,000) = 70,000; no 87A above 5L
        expectedSlabTax: 70000,
        expectedRebate: 0,
        expectedTotalTax: 72800,
      },
      {
        ageGroup: 'super_senior',
        grossIncome: 850000,
        expectedExemption: 500000,
        // taxable 8,00,000: 0-5L (0) + 5L-8L (60,000) = 60,000; no 87A above 5L
        expectedSlabTax: 60000,
        expectedRebate: 0,
        expectedTotalTax: 62400,
      },
    ])(
      'applies $ageGroup slabs and 87A rebate correctly at gross ₹$grossIncome',
      ({
        ageGroup,
        grossIncome,
        expectedExemption,
        expectedSlabTax,
        expectedRebate,
        expectedTotalTax,
      }) => {
        const result = calculateOldRegimeTax({ grossIncome, salaried: true, ageGroup });
        expect(result.exemptionLimit).toBe(expectedExemption);
        expect(result.slabTax).toBe(expectedSlabTax);
        expect(result.rebate87A).toBe(expectedRebate);
        expect(result.totalTax).toBe(expectedTotalTax);
      },
    );
  });

  describe('compareTaxRegimes', () => {
    it('recommends new regime when deductions are low and computes exact breakEvenExtraDeductions', () => {
      const comparison = compareTaxRegimes({
        grossIncome: 1500000,
        salaried: true,
        section80C: 100000,
      });

      expect(comparison.recommended).toBe('new');
      expect(comparison.savingsInr).toBe(
        comparison.oldRegime.totalTax - comparison.newRegime.totalTax,
      );
      expect(comparison.breakEvenExtraDeductions).toBeGreaterThan(0);
      expect(comparison.additionalDeductionsNeeded).toBe(
        comparison.breakEvenExtraDeductions - 100000,
      );

      // Verify breakEvenExtraDeductions is the exact minimum threshold where Old <= New
      const atBreakEven = calculateOldRegimeTax({
        grossIncome: 1500000,
        salaried: true,
        otherDeductions: comparison.breakEvenExtraDeductions,
      });
      const justBelowBreakEven = calculateOldRegimeTax({
        grossIncome: 1500000,
        salaried: true,
        otherDeductions: comparison.breakEvenExtraDeductions - 1,
      });
      expect(atBreakEven.totalTax).toBeLessThanOrEqual(comparison.newRegime.totalTax);
      expect(justBelowBreakEven.totalTax).toBeGreaterThan(comparison.newRegime.totalTax);
    });

    it('recommends old regime when total deductions make old cheaper', () => {
      const comparison = compareTaxRegimes({
        grossIncome: 1500000,
        salaried: true,
        section80C: 150000,
        homeLoan24b: 200000,
        hra: 250000,
        section80D: 50000,
      });

      expect(comparison.recommended).toBe('old');
      expect(comparison.savingsInr).toBe(
        comparison.newRegime.totalTax - comparison.oldRegime.totalTax,
      );
      expect(comparison.additionalDeductionsNeeded).toBe(0);
    });

    it('returns tie with zero savings when both regimes owe ₹0 tax', () => {
      const comparison = compareTaxRegimes({ grossIncome: 500000, salaried: true });
      expect(comparison.recommended).toBe('tie');
      expect(comparison.savingsInr).toBe(0);
      expect(comparison.breakEvenExtraDeductions).toBe(0);
    });
  });

  describe('calculateFD & calculateRD', () => {
    it('computes quarterly-compounded FD maturity and interest accurately', () => {
      const fd = calculateFD({
        principal: 100000,
        annualRatePct: 7,
        tenureMonths: 12,
      });

      expect(fd.maturityAmount).toBeCloseTo(107185.9, 2);
      expect(fd.interestEarned).toBeCloseTo(7185.9, 2);
      expect(fd.tdsApplicable).toBe(false);
      expect(fd.tdsAmount).toBe(0);
      expect(fd.netMaturityAmount).toBe(fd.maturityAmount);
    });

    it('enforces optional FD TDS thresholds (>₹40,000 standard, >₹50,000 senior)', () => {
      // ₹6,00,000 @ 7% for 12 months => ~₹43,115.42 annual interest (between 40k and 50k)
      const standardWithTds = calculateFD({
        principal: 600000,
        annualRatePct: 7,
        tenureMonths: 12,
        seniorCitizen: false,
        includeTds: true,
      });
      expect(standardWithTds.tdsThreshold).toBe(40000);
      expect(standardWithTds.tdsApplicable).toBe(true);
      expect(standardWithTds.tdsAmount).toBeCloseTo(standardWithTds.interestEarned * 0.1, 1);
      expect(standardWithTds.netInterestEarned).toBeCloseTo(
        standardWithTds.interestEarned - standardWithTds.tdsAmount,
        2,
      );

      const seniorBelow50k = calculateFD({
        principal: 600000,
        annualRatePct: 7,
        tenureMonths: 12,
        seniorCitizen: true,
        includeTds: true,
      });
      expect(seniorBelow50k.tdsThreshold).toBe(50000);
      expect(seniorBelow50k.tdsApplicable).toBe(false);
      expect(seniorBelow50k.tdsAmount).toBe(0);

      const seniorAbove50k = calculateFD({
        principal: 800000,
        annualRatePct: 7,
        tenureMonths: 12,
        seniorCitizen: true,
        includeTds: true,
      });
      expect(seniorAbove50k.tdsApplicable).toBe(true);
      expect(seniorAbove50k.tdsAmount).toBeGreaterThan(5000);

      // Default includeTds=false does not deduct TDS even above threshold
      const withoutTdsFlag = calculateFD({
        principal: 800000,
        annualRatePct: 7,
        tenureMonths: 12,
        includeTds: false,
      });
      expect(withoutTdsFlag.tdsApplicable).toBe(false);
      expect(withoutTdsFlag.tdsAmount).toBe(0);
    });

    it('computes quarterly-compounded RD maturity, interest, and optional TDS threshold', () => {
      const rd = calculateRD({
        monthlyDeposit: 5000,
        annualRatePct: 7,
        tenureMonths: 12,
      });

      const r = 0.07;
      let expectedRaw = 0;
      for (let k = 1; k <= 12; k += 1) {
        expectedRaw += 5000 * Math.pow(1 + r / 4, 4 * (k / 12));
      }

      expect(rd.totalDeposited).toBe(60000);
      expect(rd.maturityAmount).toBeCloseTo(expectedRaw, 2);
      expect(rd.interestEarned).toBeCloseTo(expectedRaw - 60000, 2);
      expect(rd.tdsApplicable).toBe(false);

      // Large RD exceeding ₹40,000 standard annualized interest threshold
      const highRdStd = calculateRD({
        monthlyDeposit: 100000,
        annualRatePct: 8,
        tenureMonths: 12,
        seniorCitizen: false,
        includeTds: true,
      });
      expect(highRdStd.annualizedInterest).toBeGreaterThan(40000);
      expect(highRdStd.tdsThreshold).toBe(40000);
      expect(highRdStd.tdsApplicable).toBe(true);
      expect(highRdStd.tdsAmount).toBeCloseTo(highRdStd.interestEarned * 0.1, 1);

      // Senior threshold at ₹50,000
      const highRdSenior = calculateRD({
        monthlyDeposit: 90000,
        annualRatePct: 8,
        tenureMonths: 12,
        seniorCitizen: true,
        includeTds: true,
      });
      // ~₹47,200 interest -> below ₹50k senior threshold, above ₹40k standard
      expect(highRdSenior.annualizedInterest).toBeGreaterThan(40000);
      expect(highRdSenior.annualizedInterest).toBeLessThan(50000);
      expect(highRdSenior.tdsThreshold).toBe(50000);
      expect(highRdSenior.tdsApplicable).toBe(false);
    });
  });
});
