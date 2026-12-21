'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, FileEdit, History } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/Providers';
import { apiFetch, ApiError, formatMoney } from '@/lib/api';

interface PolicyItem {
  id: string;
  policyNumber: string;
  status: string;
  effectiveDate: string;
  expiryDate: string;
  currentVersion: number;
  product: { name: string; type: string };
  customer: { firstName: string; lastName: string };
  versions: Array<{
    id: string;
    versionNumber: number;
    coverageAmountMinor: number;
    deductibleMinor: number;
    premiumMinor: number;
    changeReason: string;
  }>;
}

export default function PoliciesPage() {
  const qc = useQueryClient();
  const { addToast } = useToast();
  const [selectedPolicyId, setSelectedPolicyId] = useState<string | null>(null);
  const [endorseDesc, setEndorseDesc] = useState('');
  const [endorseCovDollars, setEndorseCovDollars] = useState('');

  const { data: policies = [], isLoading } = useQuery({
    queryKey: ['policies'],
    queryFn: () => apiFetch<PolicyItem[]>('/policies'),
  });

  const { data: detail } = useQuery({
    queryKey: ['policy-detail', selectedPolicyId],
    queryFn: () => apiFetch<PolicyItem & { endorsements: any[]; insuredParties: any[] }>(`/policies/${selectedPolicyId}`),
    enabled: Boolean(selectedPolicyId),
  });

  const renewMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/policies/${id}/renew`, { method: 'POST' }),
    onSuccess: () => {
      addToast('Policy renewed for 12 months (new version created)', 'success');
      qc.invalidateQueries({ queryKey: ['policies'] });
      qc.invalidateQueries({ queryKey: ['policy-detail'] });
    },
    onError: (err) => addToast(err instanceof ApiError ? err.message : 'Renewal failed', 'error'),
  });

  const endorseMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/policies/${id}/endorsements`, {
        method: 'POST',
        body: JSON.stringify({
          type: 'COVERAGE_ADJUSTMENT',
          description: endorseDesc || 'Coverage limit adjustment request',
          ...(endorseCovDollars ? { newCoverageMinor: Math.round(Number(endorseCovDollars) * 100) } : {}),
        }),
      }),
    onSuccess: () => {
      addToast('Endorsement requested', 'success');
      setEndorseDesc('');
      setEndorseCovDollars('');
      qc.invalidateQueries({ queryKey: ['policy-detail'] });
    },
    onError: (err) => addToast(err instanceof ApiError ? err.message : 'Endorsement failed', 'error'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A43]">Policies & Version History</h1>
        <p className="text-sm text-slate-500">
          Manage active policies, renewals, and immutable endorsement versions.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3.5">Policy #</th>
              <th className="px-5 py-3.5">Policyholder</th>
              <th className="px-5 py-3.5">Product</th>
              <th className="px-5 py-3.5">Coverage Limit</th>
              <th className="px-5 py-3.5">Version</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">Loading policies...</td></tr>
            ) : policies.length === 0 ? (
              <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-500">No policies found.</td></tr>
            ) : (
              policies.map((p) => {
                const latest = p.versions[0];
                return (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-semibold text-[#102A43]">{p.policyNumber}</td>
                    <td className="px-5 py-3.5">{p.customer.firstName} {p.customer.lastName}</td>
                    <td className="px-5 py-3.5">{p.product.name}</td>
                    <td className="px-5 py-3.5">{formatMoney(latest?.coverageAmountMinor)}</td>
                    <td className="px-5 py-3.5">v{p.currentVersion}</td>
                    <td className="px-5 py-3.5"><StatusBadge status={p.status} /></td>
                    <td className="px-5 py-3.5 text-right space-x-2">
                      <button
                        onClick={() => setSelectedPolicyId(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                      >
                        <History className="w-3.5 h-3.5" /> Details
                      </button>
                      <button
                        onClick={() => renewMutation.mutate(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#059669] hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Renew
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {detail && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-[#102A43]">{detail.policyNumber} — Version History</h2>
              <p className="text-xs text-slate-500">
                Historical versions are preserved whenever an endorsement or renewal is approved.
              </p>
            </div>
            <button onClick={() => setSelectedPolicyId(null)} className="text-xs text-slate-500 hover:underline">
              Close
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-[#102A43]">Immutable Policy Versions</h3>
              {detail.versions.map((v) => (
                <div key={v.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1">
                  <div className="flex justify-between font-semibold text-[#102A43]">
                    <span>Version {v.versionNumber}</span>
                    <span>Limit: {formatMoney(v.coverageAmountMinor)}</span>
                  </div>
                  <p className="text-slate-600">{v.changeReason}</p>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#102A43] flex items-center gap-1.5">
                <FileEdit className="w-4 h-4 text-[#2563EB]" /> Request Endorsement
              </h3>
              <input
                placeholder="Reason for coverage adjustment..."
                value={endorseDesc}
                onChange={(e) => setEndorseDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <input
                type="number"
                placeholder="New coverage limit (USD, optional)"
                value={endorseCovDollars}
                onChange={(e) => setEndorseCovDollars(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <button
                onClick={() => endorseMutation.mutate(detail.id)}
                className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold"
              >
                Submit Endorsement Request
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
