'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Calculator, CheckCircle2, ShieldAlert } from 'lucide-react';
import { ShieldLogo } from '@/components/ui/ShieldLogo';
import { useToast } from '@/components/Providers';
import { apiFetch, ApiError, formatMoney } from '@/lib/api';

interface Product {
  id: string;
  code: string;
  name: string;
  type: string;
  description: string;
  minCoverageMinor: number;
  maxCoverageMinor: number;
  coverages: Array<{
    id: string;
    name: string;
    description: string;
    limitMinor: number;
    deductibleMinor: number;
  }>;
}

interface CalcResult {
  eligible: boolean;
  eligibility_reasons: string[];
  breakdown: {
    base_premium_minor: number;
    coverage_charge_minor: number;
    risk_adjustment_minor: number;
    deductible_credit_minor: number;
    tax_minor: number;
    total_premium_minor: number;
    monthly_equivalent_minor: number;
  };
  applied_rule_version: string;
  explanation: string;
}

export default function QuoteWizardPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const { data: products = [], isLoading } = useQuery({
    queryKey: ['public-products'],
    queryFn: () => apiFetch<Product[]>('/products'),
  });

  const [productId, setProductId] = useState('');
  const [coverageId, setCoverageId] = useState('');
  const [coverageDollars, setCoverageDollars] = useState(100000);
  const [deductibleDollars, setDeductibleDollars] = useState(1000);
  const [applicantAge, setApplicantAge] = useState(32);
  const [riskTier, setRiskTier] = useState<'LOW' | 'STANDARD' | 'HIGH'>('STANDARD');
  const [termMonths, setTermMonths] = useState(12);
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [calcResult, setCalcResult] = useState<CalcResult | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedProduct = products.find((p) => p.id === productId) || products[0];
  const activeProductId = selectedProduct?.id || '';
  const activeCoverageId =
    coverageId && selectedProduct?.coverages.some((c) => c.id === coverageId)
      ? coverageId
      : selectedProduct?.coverages[0]?.id || '';

  async function handleCalculate() {
    if (!activeProductId || !activeCoverageId) return;
    setBusy(true);
    try {
      const res = await apiFetch<CalcResult>('/quotes/calculate', {
        method: 'POST',
        body: JSON.stringify({
          productId: activeProductId,
          coverageId: activeCoverageId,
          effectiveDate,
          termMonths,
          applicantAge,
          riskTier,
          coverageAmountMinor: Math.round(coverageDollars * 100),
          deductibleMinor: Math.round(deductibleDollars * 100),
        }),
      });
      setCalcResult(res);
      addToast('Server-side premium calculated', 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        addToast('Please sign in first to calculate and save your quote', 'info');
        router.push('/login');
      } else {
        addToast(err instanceof ApiError ? err.message : 'Calculation failed', 'error');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitQuote() {
    if (!activeProductId || !activeCoverageId) return;
    setBusy(true);
    try {
      await apiFetch('/quotes', {
        method: 'POST',
        body: JSON.stringify({
          productId: activeProductId,
          coverageId: activeCoverageId,
          effectiveDate,
          termMonths,
          applicantAge,
          riskTier,
          coverageAmountMinor: Math.round(coverageDollars * 100),
          deductibleMinor: Math.round(deductibleDollars * 100),
        }),
      });
      addToast('Quote submitted for Underwriter review!', 'success');
      router.push('/dashboard/quotes');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push('/login');
      } else {
        addToast(err instanceof ApiError ? err.message : 'Quote submission failed', 'error');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB]">
      <header className="bg-white border-b border-slate-200 px-6 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <ShieldLogo className="w-8 h-8" />
          <span className="text-xl font-bold text-[#102A43]">InsureCore</span>
        </Link>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Portal
        </Link>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-[#102A43]">Get an Instant Insurance Quote</h1>
          <p className="text-slate-600 mt-1">
            All premiums and eligibility checks are computed server-side by our Python Decimal
            rating engine.
          </p>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            {isLoading ? (
              <p className="text-sm text-slate-500">Loading insurance products...</p>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Insurance Product
                    </label>
                    <select
                      value={activeProductId}
                      onChange={(e) => {
                        setProductId(e.target.value);
                        setCoverageId('');
                        setCalcResult(null);
                      }}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.type})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Coverage Tier
                    </label>
                    <select
                      value={activeCoverageId}
                      onChange={(e) => {
                        setCoverageId(e.target.value);
                        const cov = selectedProduct?.coverages.find((c) => c.id === e.target.value);
                        if (cov) {
                          setCoverageDollars(cov.limitMinor / 100);
                          setDeductibleDollars(cov.deductibleMinor / 100);
                        }
                      }}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
                    >
                      {selectedProduct?.coverages.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (Limit {formatMoney(c.limitMinor)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Coverage Amount (USD)
                    </label>
                    <input
                      type="number"
                      min={1000}
                      step={5000}
                      value={coverageDollars}
                      onChange={(e) => setCoverageDollars(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Deductible (USD)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={250}
                      value={deductibleDollars}
                      onChange={(e) => setDeductibleDollars(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Applicant Age
                    </label>
                    <input
                      type="number"
                      min={18}
                      max={100}
                      value={applicantAge}
                      onChange={(e) => setApplicantAge(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Risk Tier
                    </label>
                    <select
                      value={riskTier}
                      onChange={(e) => setRiskTier(e.target.value as 'LOW' | 'STANDARD' | 'HIGH')}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
                    >
                      <option value="LOW">Low Risk</option>
                      <option value="STANDARD">Standard</option>
                      <option value="HIGH">High Risk</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Term (Months)
                    </label>
                    <select
                      value={termMonths}
                      onChange={(e) => setTermMonths(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
                    >
                      <option value={6}>6 Months</option>
                      <option value={12}>12 Months</option>
                      <option value={24}>24 Months</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Effective Date
                  </label>
                  <input
                    type="date"
                    value={effectiveDate}
                    onChange={(e) => setEffectiveDate(e.target.value)}
                    className="w-full sm:w-64 px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <div className="pt-3 flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCalculate}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#102A43] hover:bg-[#1a3e5e] text-white text-sm font-semibold disabled:opacity-60"
                  >
                    <Calculator className="w-4 h-4" />
                    Calculate Server Premium
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSubmitQuote}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#059669] hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60"
                  >
                    Submit for Underwriting
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Premium Breakdown Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-[#102A43]">Premium Breakdown</h2>
            {!calcResult ? (
              <p className="text-sm text-slate-500">
                Click &ldquo;Calculate Server Premium&rdquo; to preview your actuarial breakdown and
                eligibility status.
              </p>
            ) : (
              <div className="space-y-4">
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    calcResult.eligible
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {calcResult.eligible ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {calcResult.eligible
                      ? `Eligible (${calcResult.applied_rule_version})`
                      : calcResult.eligibility_reasons.join('; ')}
                  </span>
                </div>

                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <dt>Base Premium</dt>
                    <dd className="font-medium">{formatMoney(calcResult.breakdown.base_premium_minor)}</dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>Coverage Charge</dt>
                    <dd className="font-medium">{formatMoney(calcResult.breakdown.coverage_charge_minor)}</dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>Risk Adjustment</dt>
                    <dd className="font-medium">{formatMoney(calcResult.breakdown.risk_adjustment_minor)}</dd>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <dt>Deductible Credit</dt>
                    <dd className="font-medium">-{formatMoney(calcResult.breakdown.deductible_credit_minor)}</dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>Taxes & Fees</dt>
                    <dd className="font-medium">{formatMoney(calcResult.breakdown.tax_minor)}</dd>
                  </div>
                  <div className="pt-3 border-t border-slate-200 flex justify-between text-base font-bold text-[#102A43]">
                    <dt>Total Term Premium</dt>
                    <dd>{formatMoney(calcResult.breakdown.total_premium_minor)}</dd>
                  </div>
                  <div className="flex justify-between text-xs text-slate-500">
                    <dt>Monthly Equivalent</dt>
                    <dd>{formatMoney(calcResult.breakdown.monthly_equivalent_minor)}/mo</dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
