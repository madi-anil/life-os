import { useMemo, useState } from 'react';
import {
  Calculator,
  ChevronDown,
  ChevronUp,
  Landmark,
  PiggyBank,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { calculateFD, calculateRD, compareTaxRegimes } from '@life-os/shared';
import { Button, Input, Label, Select, Switch } from '../ui/primitives.jsx';
import { formatINR } from '../../lib/utils.js';

const AGE_GROUP_OPTIONS = [
  { value: 'standard', label: 'Below 60 years' },
  { value: 'senior', label: '60 – 79 years (Senior)' },
  { value: 'super_senior', label: '80+ years (Super Senior)' },
];

const TAX_PRESETS = [
  { label: '₹12.75L', value: '1275000' },
  { label: '₹15L', value: '1500000' },
  { label: '₹20L', value: '2000000' },
  { label: '₹30L', value: '3000000' },
];

const TENURE_PRESETS = [12, 24, 36, 60];

const wholeInrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function formatWholeINR(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return wholeInrFormatter.format(0);
  return wholeInrFormatter.format(Math.round(num));
}

function formatSlabRange(from, to) {
  const fromLakhs = from / 100000;
  if (to === null || to === undefined) {
    return `Above ₹${fromLakhs}L`;
  }
  const toLakhs = to / 100000;
  return `₹${fromLakhs}L – ₹${toLakhs}L`;
}

function RegimeSummaryCard({ result, isRecommended, savingsInr, showSlabs }) {
  const isNew = result.regime === 'new';
  const title = isNew ? 'New Regime (FY 2026–27)' : 'Old Regime';
  const subtitle = isNew
    ? 'Default · ₹75k std deduction (salaried) + 87A up to ₹12L'
    : 'With Chapter VI-A, HRA & Sec 24(b) deductions';

  return (
    <div
      className={
        isRecommended
          ? 'frosted-card rounded-2xl border-2 border-[#2F9E74]/60 p-5'
          : 'frosted-card rounded-2xl p-5'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-semibold text-[var(--text)]">{title}</h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p>
        </div>
        {isRecommended && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/15 px-2.5 py-1 text-xs font-semibold tabular-nums text-[var(--leaf-text)]">
            Saves {formatWholeINR(savingsInr)}
          </span>
        )}
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div>
          <p className="text-xs font-medium text-[var(--text-muted)]">Estimated total tax</p>
          <p
            data-testid={`tax-total-${result.regime}`}
            className="mt-0.5 font-display text-3xl font-bold tabular-nums text-[var(--text)]"
          >
            {formatWholeINR(result.totalTax)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-[var(--text-muted)]">Effective rate</p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--text)]">
            {result.effectiveRatePct.toFixed(2)}%
          </p>
        </div>
      </div>

      <dl className="mt-3 space-y-2 text-sm">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--text-muted)]">Standard deduction</dt>
          <dd className="font-medium tabular-nums text-[var(--text)]">
            {formatWholeINR(result.standardDeduction)}
          </dd>
        </div>
        {!isNew && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--text-muted)]">Chapter VI-A / HRA / 24(b)</dt>
            <dd className="font-medium tabular-nums text-[var(--text)]">
              {formatWholeINR(result.deductions.chapter6aTotal)}
            </dd>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--text-muted)]">Taxable income</dt>
          <dd className="font-semibold tabular-nums text-[var(--text)]">
            {formatWholeINR(result.taxableIncome)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--text-muted)]">Slab tax</dt>
          <dd className="font-medium tabular-nums text-[var(--text)]">
            {formatWholeINR(result.slabTax)}
          </dd>
        </div>
        {result.rebate87A > 0 && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--leaf-text)]">Section 87A rebate</dt>
            <dd className="font-medium tabular-nums text-[var(--leaf-text)]">
              −{formatWholeINR(result.rebate87A)}
            </dd>
          </div>
        )}
        {isNew && result.marginalRelief > 0 && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--leaf-text)]">87A marginal relief</dt>
            <dd className="font-medium tabular-nums text-[var(--leaf-text)]">
              −{formatWholeINR(result.marginalRelief)}
            </dd>
          </div>
        )}
        {result.surcharge > 0 && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--text-muted)]">Surcharge ({result.surchargeRatePct}%)</dt>
            <dd className="font-medium tabular-nums text-[var(--text)]">
              {formatWholeINR(result.surcharge)}
            </dd>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[var(--text-muted)]">Health &amp; Education Cess (4%)</dt>
          <dd className="font-medium tabular-nums text-[var(--text)]">
            {formatWholeINR(result.cess)}
          </dd>
        </div>
      </dl>

      {showSlabs && (
        <div className="mt-4 border-t border-[var(--border)] pt-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Slab breakdown
          </p>
          <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            {result.slabs.map((slab) => (
              <div
                key={`${result.regime}-${slab.from}`}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <span className="text-[var(--text-muted)]">
                  {formatSlabRange(slab.from, slab.to)} · {slab.ratePct}%
                </span>
                <span className="font-medium tabular-nums text-[var(--text)]">
                  {formatWholeINR(slab.tax)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function IndiaCalculatorsPanel() {
  // Income Tax state
  const [grossIncome, setGrossIncome] = useState('1500000');
  const [salaried, setSalaried] = useState(true);
  const [ageGroup, setAgeGroup] = useState('standard');
  const [section80C, setSection80C] = useState('150000');
  const [section80D, setSection80D] = useState('25000');
  const [hra, setHra] = useState('0');
  const [homeLoan24b, setHomeLoan24b] = useState('0');
  const [otherDeductions, setOtherDeductions] = useState('0');
  const [showSlabs, setShowSlabs] = useState(false);

  // FD state
  const [fdPrincipal, setFdPrincipal] = useState('500000');
  const [fdRate, setFdRate] = useState('7.25');
  const [fdMonths, setFdMonths] = useState('24');
  const [fdSenior, setFdSenior] = useState(false);
  const [fdIncludeTds, setFdIncludeTds] = useState(false);

  // RD state
  const [rdMonthly, setRdMonthly] = useState('10000');
  const [rdRate, setRdRate] = useState('7.0');
  const [rdMonths, setRdMonths] = useState('24');
  const [rdSenior, setRdSenior] = useState(false);
  const [rdIncludeTds, setRdIncludeTds] = useState(false);

  const taxComparison = useMemo(
    () =>
      compareTaxRegimes({
        grossIncome,
        salaried,
        ageGroup,
        section80C,
        section80D,
        hra,
        homeLoan24b,
        otherDeductions,
      }),
    [grossIncome, salaried, ageGroup, section80C, section80D, hra, homeLoan24b, otherDeductions],
  );

  const fdResult = useMemo(
    () =>
      calculateFD({
        principal: fdPrincipal,
        annualRatePct: fdRate,
        tenureMonths: fdMonths,
        seniorCitizen: fdSenior,
        includeTds: fdIncludeTds,
      }),
    [fdPrincipal, fdRate, fdMonths, fdSenior, fdIncludeTds],
  );

  const rdResult = useMemo(
    () =>
      calculateRD({
        monthlyDeposit: rdMonthly,
        annualRatePct: rdRate,
        tenureMonths: rdMonths,
        seniorCitizen: rdSenior,
        includeTds: rdIncludeTds,
      }),
    [rdMonthly, rdRate, rdMonths, rdSenior, rdIncludeTds],
  );

  const raw80C = Number(section80C) || 0;
  const raw24b = Number(homeLoan24b) || 0;

  return (
    <div className="space-y-8">
      {/* Privacy Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2F9E74]/15 text-[var(--leaf-text)]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-[var(--text)]">
              On-Device · No data leaves your browser
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Tax slabs (FY 2026–27 / AY 2027–28) and quarterly FD/RD compounding run locally.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-[#2F9E74]/30 bg-[#2F9E74]/12 px-2.5 py-1 text-xs font-semibold text-[var(--leaf-text)]">
          On-Device
        </span>
      </div>

      {/* Income Tax Estimator */}
      <section aria-labelledby="tax-estimator-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <div>
              <h2 id="tax-estimator-heading" className="font-display text-xl font-semibold">
                Income Tax Estimator (FY 2026–27 / AY 2027–28)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Compare New Regime vs Old Regime with 87A rebate, marginal relief, surcharge &amp;
                4% cess.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowSlabs((prev) => !prev)}
            aria-expanded={showSlabs}
          >
            {showSlabs ? (
              <>
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
                Hide slab breakdown
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
                Show slab breakdown
              </>
            )}
          </Button>
        </div>

        {/* Inputs card */}
        <div className="flat-panel rounded-2xl p-5 space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <Label htmlFor="tax-gross-income">Annual gross income (₹)</Label>
              <Input
                id="tax-gross-income"
                name="grossIncome"
                type="number"
                min="0"
                step="1000"
                inputMode="numeric"
                value={grossIncome}
                onChange={(e) => setGrossIncome(e.target.value)}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {TAX_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setGrossIncome(preset.value)}
                    className={`rounded-md border px-2 py-1 text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                      String(grossIncome) === preset.value
                        ? 'border-[#F2A61D] bg-[#F2A61D]/15 text-[var(--text)]'
                        : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label htmlFor="tax-age-group">Age category (Old Regime)</Label>
              <Select
                id="tax-age-group"
                value={ageGroup}
                onValueChange={setAgeGroup}
                aria-label="Age category"
                options={AGE_GROUP_OPTIONS}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5">
              <div>
                <Label htmlFor="tax-salaried" className="mb-0 text-sm font-semibold">
                  Salaried / Pensioner
                </Label>
                <p className="text-xs text-[var(--text-muted)]">
                  Applies ₹75k (New) / ₹50k (Old) std deduction
                </p>
              </div>
              <Switch
                id="tax-salaried"
                checked={salaried}
                onCheckedChange={setSalaried}
                aria-label="Salaried or pensioner"
              />
            </div>
          </div>

          <div className="border-t border-[var(--border)] pt-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Old Regime deductions (Chapter VI-A, HRA &amp; Home Loan)
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <Label htmlFor="tax-80c">Sec 80C (max ₹1.5L)</Label>
                <Input
                  id="tax-80c"
                  name="section80C"
                  type="number"
                  min="0"
                  step="1000"
                  inputMode="numeric"
                  value={section80C}
                  onChange={(e) => setSection80C(e.target.value)}
                />
                {raw80C > 150000 && (
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">Capped at ₹1,50,000</p>
                )}
              </div>
              <div>
                <Label htmlFor="tax-80d">Sec 80D (Health)</Label>
                <Input
                  id="tax-80d"
                  name="section80D"
                  type="number"
                  min="0"
                  step="1000"
                  inputMode="numeric"
                  value={section80D}
                  onChange={(e) => setSection80D(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="tax-hra">HRA exemption</Label>
                <Input
                  id="tax-hra"
                  name="hra"
                  type="number"
                  min="0"
                  step="1000"
                  inputMode="numeric"
                  value={hra}
                  onChange={(e) => setHra(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="tax-24b">Sec 24(b) (max ₹2L)</Label>
                <Input
                  id="tax-24b"
                  name="homeLoan24b"
                  type="number"
                  min="0"
                  step="1000"
                  inputMode="numeric"
                  value={homeLoan24b}
                  onChange={(e) => setHomeLoan24b(e.target.value)}
                />
                {raw24b > 200000 && (
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">Capped at ₹2,00,000</p>
                )}
              </div>
              <div>
                <Label htmlFor="tax-other">Other (NPS / 80G)</Label>
                <Input
                  id="tax-other"
                  name="otherDeductions"
                  type="number"
                  min="0"
                  step="1000"
                  inputMode="numeric"
                  value={otherDeductions}
                  onChange={(e) => setOtherDeductions(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Comparison verdict banner */}
        <div
          data-testid="tax-verdict"
          className="frosted-card flex flex-col gap-3 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2F9E74]/15 text-[var(--leaf-text)]">
              <TrendingUp className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-base font-semibold text-[var(--text)]">
                {taxComparison.recommended === 'tie'
                  ? 'Both regimes result in identical tax'
                  : taxComparison.recommended === 'new'
                    ? `New Regime saves ${formatWholeINR(taxComparison.savingsInr)}`
                    : `Old Regime saves ${formatWholeINR(taxComparison.savingsInr)}`}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Break-even Old Regime deductions threshold:{' '}
                <strong className="tabular-nums text-[var(--text)]">
                  {formatWholeINR(taxComparison.breakEvenExtraDeductions)}
                </strong>
                {taxComparison.recommended === 'new' &&
                  taxComparison.additionalDeductionsNeeded > 0 && (
                    <span className="tabular-nums">
                      {' '}
                      · Need {formatWholeINR(taxComparison.additionalDeductionsNeeded)} more to
                      match New Regime
                    </span>
                  )}
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-[var(--text-muted)]">Annual tax savings</p>
            <p className="font-display text-2xl font-bold tabular-nums text-[var(--leaf-text)]">
              {formatWholeINR(taxComparison.savingsInr)}
            </p>
          </div>
        </div>

        {/* Side-by-side comparison cards */}
        <div className="grid gap-4 lg:grid-cols-2">
          <RegimeSummaryCard
            result={taxComparison.newRegime}
            isRecommended={taxComparison.recommended === 'new'}
            savingsInr={taxComparison.savingsInr}
            showSlabs={showSlabs}
          />
          <RegimeSummaryCard
            result={taxComparison.oldRegime}
            isRecommended={taxComparison.recommended === 'old'}
            savingsInr={taxComparison.savingsInr}
            showSlabs={showSlabs}
          />
        </div>
      </section>

      {/* FD & RD Calculators */}
      <section aria-labelledby="fd-rd-heading" className="space-y-4">
        <div className="flex items-center gap-2">
          <Landmark className="h-5 w-5 text-[#2F9E74]" aria-hidden="true" />
          <div>
            <h2 id="fd-rd-heading" className="font-display text-xl font-semibold">
              FD &amp; RD Calculators
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Quarterly compounding with optional 10% TDS threshold check (₹40k / ₹50k senior).
            </p>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {/* FD Card */}
          <div className="frosted-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-[#F2A61D]" aria-hidden="true" />
                <h3 className="font-display text-lg font-semibold">Fixed Deposit (FD)</h3>
              </div>
              <span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                Quarterly compounded
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="fd-principal">Principal (₹)</Label>
                <Input
                  id="fd-principal"
                  name="fdPrincipal"
                  type="number"
                  min="0"
                  step="1000"
                  inputMode="numeric"
                  value={fdPrincipal}
                  onChange={(e) => setFdPrincipal(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="fd-rate">Interest rate (% p.a.)</Label>
                <Input
                  id="fd-rate"
                  name="fdRate"
                  type="number"
                  min="0"
                  max="30"
                  step="0.05"
                  inputMode="decimal"
                  value={fdRate}
                  onChange={(e) => setFdRate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="fd-months">Tenure (months)</Label>
                <Input
                  id="fd-months"
                  name="fdMonths"
                  type="number"
                  min="1"
                  max="600"
                  step="1"
                  inputMode="numeric"
                  value={fdMonths}
                  onChange={(e) => setFdMonths(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TENURE_PRESETS.map((m) => (
                <button
                  key={`fd-tenure-${m}`}
                  type="button"
                  onClick={() => setFdMonths(String(m))}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    Number(fdMonths) === m
                      ? 'border-[#2F9E74] bg-[#2F9E74]/15 text-[var(--leaf-text)]'
                      : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                <Label htmlFor="fd-senior" className="mb-0 text-xs font-medium">
                  Senior citizen (₹50k TDS)
                </Label>
                <Switch
                  id="fd-senior"
                  checked={fdSenior}
                  onCheckedChange={setFdSenior}
                  aria-label="FD senior citizen"
                />
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                <Label htmlFor="fd-tds" className="mb-0 text-xs font-medium">
                  Deduct 10% TDS if due
                </Label>
                <Switch
                  id="fd-tds"
                  checked={fdIncludeTds}
                  onCheckedChange={setFdIncludeTds}
                  aria-label="FD include TDS"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-3">
                <div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {fdResult.tdsApplicable ? 'Net maturity (after TDS)' : 'Maturity value'}
                  </p>
                  <p
                    data-testid="fd-maturity"
                    className="mt-0.5 font-display text-2xl font-bold tabular-nums text-[var(--text)]"
                  >
                    {formatINR(fdIncludeTds ? fdResult.netMaturityAmount : fdResult.maturityAmount)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[var(--text-muted)]">Interest earned</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--leaf-text)]">
                    +{formatINR(fdResult.interestEarned)}
                  </p>
                </div>
              </div>
              <dl className="mt-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Principal invested</dt>
                  <dd className="font-medium tabular-nums text-[var(--text)]">
                    {formatINR(fdResult.principal)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Annualized interest</dt>
                  <dd className="font-medium tabular-nums text-[var(--text)]">
                    {formatINR(fdResult.annualizedInterest)} / yr
                  </dd>
                </div>
                {fdIncludeTds && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">
                      Estimated TDS (threshold {formatWholeINR(fdResult.tdsThreshold)}/yr)
                    </dt>
                    <dd
                      className={
                        fdResult.tdsApplicable
                          ? 'font-semibold tabular-nums text-[var(--rose-text)]'
                          : 'font-medium tabular-nums text-[var(--leaf-text)]'
                      }
                    >
                      {fdResult.tdsApplicable
                        ? `−${formatINR(fdResult.tdsAmount)}`
                        : '₹0.00 (Exempt)'}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          {/* RD Card */}
          <div className="frosted-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PiggyBank className="h-4 w-4 text-[#2F9E74]" aria-hidden="true" />
                <h3 className="font-display text-lg font-semibold">Recurring Deposit (RD)</h3>
              </div>
              <span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                Monthly installments
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="rd-monthly">Monthly deposit (₹)</Label>
                <Input
                  id="rd-monthly"
                  name="rdMonthly"
                  type="number"
                  min="0"
                  step="500"
                  inputMode="numeric"
                  value={rdMonthly}
                  onChange={(e) => setRdMonthly(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="rd-rate">Interest rate (% p.a.)</Label>
                <Input
                  id="rd-rate"
                  name="rdRate"
                  type="number"
                  min="0"
                  max="30"
                  step="0.05"
                  inputMode="decimal"
                  value={rdRate}
                  onChange={(e) => setRdRate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="rd-months">Tenure (months)</Label>
                <Input
                  id="rd-months"
                  name="rdMonths"
                  type="number"
                  min="1"
                  max="600"
                  step="1"
                  inputMode="numeric"
                  value={rdMonths}
                  onChange={(e) => setRdMonths(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TENURE_PRESETS.map((m) => (
                <button
                  key={`rd-tenure-${m}`}
                  type="button"
                  onClick={() => setRdMonths(String(m))}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    Number(rdMonths) === m
                      ? 'border-[#2F9E74] bg-[#2F9E74]/15 text-[var(--leaf-text)]'
                      : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                <Label htmlFor="rd-senior" className="mb-0 text-xs font-medium">
                  Senior citizen (₹50k TDS)
                </Label>
                <Switch
                  id="rd-senior"
                  checked={rdSenior}
                  onCheckedChange={setRdSenior}
                  aria-label="RD senior citizen"
                />
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                <Label htmlFor="rd-tds" className="mb-0 text-xs font-medium">
                  Deduct 10% TDS if due
                </Label>
                <Switch
                  id="rd-tds"
                  checked={rdIncludeTds}
                  onCheckedChange={setRdIncludeTds}
                  aria-label="RD include TDS"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-3">
                <div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {rdResult.tdsApplicable ? 'Net maturity (after TDS)' : 'Maturity value'}
                  </p>
                  <p
                    data-testid="rd-maturity"
                    className="mt-0.5 font-display text-2xl font-bold tabular-nums text-[var(--text)]"
                  >
                    {formatINR(rdIncludeTds ? rdResult.netMaturityAmount : rdResult.maturityAmount)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[var(--text-muted)]">Interest earned</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--leaf-text)]">
                    +{formatINR(rdResult.interestEarned)}
                  </p>
                </div>
              </div>
              <dl className="mt-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Total deposited</dt>
                  <dd className="font-medium tabular-nums text-[var(--text)]">
                    {formatINR(rdResult.totalDeposited)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Annualized interest</dt>
                  <dd className="font-medium tabular-nums text-[var(--text)]">
                    {formatINR(rdResult.annualizedInterest)} / yr
                  </dd>
                </div>
                {rdIncludeTds && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">
                      Estimated TDS (threshold {formatWholeINR(rdResult.tdsThreshold)}/yr)
                    </dt>
                    <dd
                      className={
                        rdResult.tdsApplicable
                          ? 'font-semibold tabular-nums text-[var(--rose-text)]'
                          : 'font-medium tabular-nums text-[var(--leaf-text)]'
                      }
                    >
                      {rdResult.tdsApplicable
                        ? `−${formatINR(rdResult.tdsAmount)}`
                        : '₹0.00 (Exempt)'}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
