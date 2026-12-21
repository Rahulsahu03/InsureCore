'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch } from '@/lib/api';

interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  requestId?: string;
  createdAt: string;
  actor?: { email: string; firstName: string; lastName: string } | null;
}

interface RuleVer {
  id: string;
  versionTag: string;
  description: string;
  isActive: boolean;
  publishedAt: string;
}

export default function AdminGovernancePage() {
  const { data: logs = [] } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => apiFetch<AuditItem[]>('/audit-logs?limit=30'),
  });

  const { data: ruleVersions = [] } = useQuery({
    queryKey: ['rule-versions'],
    queryFn: () => apiFetch<RuleVer[]>('/products/rules/versions'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A43]">Governance, Rule Versions & Audit Trail</h1>
        <p className="text-sm text-slate-500">
          Immutable audit log and versioned rating/eligibility rulesets.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
        <h2 className="text-base font-bold text-[#102A43]">Rule Version History</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {ruleVersions.map((rv) => (
            <div key={rv.id} className="p-4 rounded-xl border border-slate-200 flex items-center justify-between">
              <div>
                <p className="font-bold text-[#102A43] text-sm">{rv.versionTag}</p>
                <p className="text-xs text-slate-500">{rv.description}</p>
              </div>
              <StatusBadge status={rv.isActive ? 'ACTIVE' : 'DRAFT'} />
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <div className="p-5 border-b border-slate-100">
          <h2 className="text-base font-bold text-[#102A43]">Immutable Audit Trail</h2>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3">Timestamp</th>
              <th className="px-5 py-3">Actor</th>
              <th className="px-5 py-3">Action</th>
              <th className="px-5 py-3">Entity</th>
              <th className="px-5 py-3">Request ID</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((l) => (
              <tr key={l.id} className="hover:bg-slate-50">
                <td className="px-5 py-3 text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                <td className="px-5 py-3 font-medium">{l.actor?.email || 'system'}</td>
                <td className="px-5 py-3 font-semibold text-[#102A43]">{l.action}</td>
                <td className="px-5 py-3 text-slate-600">{l.entityType} ({l.entityId.slice(0, 8)}...)</td>
                <td className="px-5 py-3 font-mono text-slate-400">{l.requestId?.slice(0, 12) || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
