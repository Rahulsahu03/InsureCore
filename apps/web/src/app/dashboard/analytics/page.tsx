'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Clock, Percent, TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { KpiCard } from '@/components/ui/KpiCard';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { apiFetch, formatMoney } from '@/lib/api';

interface AnalyticsData {
  total_claims: number;
  approval_rate_pct: number;
  rejection_rate_pct: number;
  avg_processing_hours: number;
  total_claimed_minor: number;
  total_settled_minor: number;
  by_product: Record<string, { count: number; claimed_minor: number; approval_rate_pct: number }>;
  anomalies: Array<{ claim_number: string; risk_score: number; severity: string; reasons: string[] }>;
  methodology_notes: string[];
}

export default function AnalyticsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['claims-analytics'],
    queryFn: () => apiFetch<AnalyticsData>('/analytics/claims'),
  });

  if (isLoading || !data) {
    return <DashboardSkeleton />;
  }

  const productData = Object.entries(data.by_product).map(([product, stats]) => ({
    product,
    claims: stats.count,
    approvalRate: stats.approval_rate_pct,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A43]">FastAPI Claims Analytics & Risk Reporting</h1>
        <p className="text-sm text-slate-500">
          Powered by Python FastAPI. Anomaly indicators are advisory only—human staff make final decisions.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Claims" value={data.total_claims} icon={TrendingUp} accent="blue" />
        <KpiCard title="Approval Rate" value={`${data.approval_rate_pct}%`} icon={Percent} accent="emerald" />
        <KpiCard title="Avg Processing" value={`${data.avg_processing_hours} hrs`} icon={Clock} accent="navy" />
        <KpiCard title="Total Settled" value={formatMoney(data.total_settled_minor)} icon={TrendingUp} accent="purple" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <h2 className="text-base font-bold text-[#102A43] mb-4">Claims by Product Line</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={productData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="product" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="claims" fill="#059669" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-[#102A43] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            Advisory Anomaly Indicators
          </h2>
          {data.anomalies.length === 0 ? (
            <p className="text-sm text-slate-500">No statistical anomalies flagged in current synthetic dataset.</p>
          ) : (
            data.anomalies.map((a) => (
              <div key={a.claim_number} className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-1">
                <div className="flex justify-between font-bold text-[#102A43]">
                  <span>{a.claim_number}</span>
                  <span>Score: {a.risk_score} ({a.severity})</span>
                </div>
                <p className="text-slate-700">{a.reasons.join('; ')}</p>
              </div>
            ))
          )}
          <div className="pt-3 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-500 mb-1">Methodology & Assumptions</p>
            <ul className="list-disc pl-4 text-xs text-slate-500 space-y-1">
              {data.methodology_notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
