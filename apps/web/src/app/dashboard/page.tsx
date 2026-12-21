'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck2,
  Shield,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiCard } from '@/components/ui/KpiCard';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch, formatMoney } from '@/lib/api';

interface SummaryResponse {
  kpis: Record<string, number>;
  recentClaims?: Array<{
    id: string;
    claimNumber: string;
    category: string;
    status: string;
    claimedAmountMinor: number;
    createdAt: string;
  }>;
}

export default function DashboardOverviewPage() {
  const { data: user } = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => apiFetch<{ firstName: string; role: { name: string } }>('/auth/me'),
  });

  const { data: summary, isLoading } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiFetch<SummaryResponse>('/dashboard/summary'),
  });

  if (isLoading || !summary) {
    return <DashboardSkeleton />;
  }

  const role = user?.role?.name || 'POLICYHOLDER';
  const k = summary.kpis;

  const chartData = [
    { name: 'Active Policies', count: k.activePolicies ?? 0 },
    { name: 'Pending Quotes', count: k.pendingQuotes ?? 0 },
    { name: 'Claims Under Review', count: k.underReviewClaims ?? 0 },
    { name: 'Settled Claims', count: k.completedSettlements ?? 0 },
  ];

  const pieData = [
    { name: 'Approved', value: k.approvedClaims ?? 1, color: '#059669' },
    { name: 'Under Review', value: k.underReviewClaims ?? 1, color: '#2563EB' },
    { name: 'Rejected', value: k.rejectedClaims ?? 0, color: '#DC2626' },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102A43]">
            Welcome back, {user?.firstName}
          </h1>
          <p className="text-sm text-slate-500">
            {role.replace(/_/g, ' ')} Workspace • Live database metrics
          </p>
        </div>
        <div className="flex gap-2">
          {(role === 'POLICYHOLDER' || role === 'AGENT') && (
            <Link
              href="/quote"
              className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Get New Quote
            </Link>
          )}
          {role === 'POLICYHOLDER' && (
            <Link
              href="/dashboard/claims"
              className="px-4 py-2 rounded-lg bg-[#059669] hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              Submit Claim
            </Link>
          )}
        </div>
      </div>

      {/* Role-Specific KPI Cards */}
      {role === 'POLICYHOLDER' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard title="Active Policies" value={k.activePolicies ?? 0} icon={Shield} accent="emerald" />
          <KpiCard title="Total Coverage" value={formatMoney(k.totalCoverageMinor)} icon={CheckCircle2} accent="blue" />
          <KpiCard title="Pending Claims" value={k.pendingClaims ?? 0} icon={FileCheck2} accent="amber" />
          <KpiCard title="Upcoming Renewals" value={k.upcomingRenewals ?? 0} icon={Clock} accent="navy" />
        </div>
      )}

      {role === 'AGENT' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard title="Assigned Customers" value={k.totalCustomers ?? 0} icon={Users} accent="blue" />
          <KpiCard title="Quotes Generated" value={k.totalQuotes ?? 0} icon={Calculator} accent="navy" />
          <KpiCard title="Active Policies" value={k.activePolicies ?? 0} icon={Shield} accent="emerald" />
          <KpiCard title="Pending Applications" value={k.pendingQuotes ?? 0} icon={Clock} accent="amber" />
        </div>
      )}

      {role === 'UNDERWRITER' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard title="Pending Applications" value={k.pendingQuotes ?? 0} icon={Clock} accent="amber" />
          <KpiCard title="Approved Quotes" value={k.approvedQuotes ?? 0} icon={CheckCircle2} accent="emerald" />
          <KpiCard title="Rejected Quotes" value={k.rejectedQuotes ?? 0} icon={AlertTriangle} accent="red" />
          <KpiCard title="Active Policies" value={k.activePolicies ?? 0} icon={Shield} accent="blue" />
        </div>
      )}

      {role === 'CLAIMS_OFFICER' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard title="New Claims" value={k.newClaims ?? 0} icon={FileCheck2} accent="amber" />
          <KpiCard title="Under Review" value={k.underReviewClaims ?? 0} icon={Activity} accent="blue" />
          <KpiCard title="Approved Claims" value={k.approvedClaims ?? 0} icon={CheckCircle2} accent="emerald" />
          <KpiCard title="Pending Appeals" value={k.appealedClaims ?? 0} icon={AlertTriangle} accent="purple" />
        </div>
      )}

      {role === 'FINANCE_OFFICER' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard title="Pending Settlements" value={k.pendingSettlements ?? 0} icon={Clock} accent="amber" />
          <KpiCard title="Completed Payouts" value={k.completedSettlements ?? 0} icon={CheckCircle2} accent="emerald" />
          <KpiCard title="Total Settled" value={formatMoney(k.settledTotalMinor)} icon={CreditCard} accent="purple" />
          <KpiCard title="Failed Payments" value={k.failedSettlements ?? 0} icon={AlertTriangle} accent="red" />
        </div>
      )}

      {role === 'ADMIN' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard title="Total Users" value={k.totalUsers ?? 0} icon={Users} accent="navy" />
          <KpiCard title="Active Policies" value={k.activePolicies ?? 0} icon={Shield} accent="emerald" />
          <KpiCard title="Premium Collected" value={formatMoney(k.premiumCollectedMinor)} icon={CreditCard} accent="blue" />
          <KpiCard title="Total Settled" value={formatMoney(k.settledTotalMinor)} icon={CheckCircle2} accent="purple" />
        </div>
      )}

      {/* Charts & Recent Activity */}
      {role !== 'POLICYHOLDER' ? (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-base font-bold text-[#102A43] mb-4">Operational Volume</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563EB" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-base font-bold text-[#102A43] mb-4">Claims Distribution</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={4}>
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#102A43]">Recent Claims Activity</h2>
            <Link href="/dashboard/claims" className="text-xs font-semibold text-[#2563EB] hover:underline">
              View all claims
            </Link>
          </div>
          {!summary.recentClaims || summary.recentClaims.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">No claims filed yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.recentClaims.map((c) => (
                <div key={c.id} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-[#102A43]">{c.claimNumber}</p>
                    <p className="text-xs text-slate-500">{c.category}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-medium text-slate-700">{formatMoney(c.claimedAmountMinor)}</span>
                    <StatusBadge status={c.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
