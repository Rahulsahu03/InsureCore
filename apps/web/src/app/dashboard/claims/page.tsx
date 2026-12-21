'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileWarning, Plus, ShieldCheck, XCircle } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/Providers';
import { apiFetch, ApiError, formatMoney } from '@/lib/api';

interface ClaimItem {
  id: string;
  claimNumber: string;
  status: string;
  category: string;
  description: string;
  incidentDate: string;
  claimedAmountMinor: number;
  approvedAmountMinor?: number | null;
  policy: { id: string; policyNumber: string };
  customer: { firstName: string; lastName: string };
  settlement?: { id: string; settlementRef: string; status: string } | null;
}

export default function ClaimsPage() {
  const qc = useQueryClient();
  const { addToast } = useToast();
  const [showNew, setShowNew] = useState(false);
  const [policyId, setPolicyId] = useState('');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState('Medical / Collision');
  const [description, setDescription] = useState('');
  const [claimedDollars, setClaimedDollars] = useState(1500);
  const [appealReason, setAppealReason] = useState('');

  const { data: user } = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => apiFetch<{ role: { name: string } }>('/auth/me'),
  });

  const { data: claims = [], isLoading } = useQuery({
    queryKey: ['claims'],
    queryFn: () => apiFetch<ClaimItem[]>('/claims'),
  });

  const { data: policies = [] } = useQuery({
    queryKey: ['policies'],
    queryFn: () => apiFetch<Array<{ id: string; policyNumber: string; status: string }>>('/policies'),
  });

  const submitClaim = useMutation({
    mutationFn: () =>
      apiFetch('/claims', {
        method: 'POST',
        body: JSON.stringify({
          policyId: policyId || policies[0]?.id,
          incidentDate,
          category,
          description,
          claimedAmountMinor: Math.round(claimedDollars * 100),
        }),
      }),
    onSuccess: () => {
      addToast('Claim submitted successfully', 'success');
      setShowNew(false);
      setDescription('');
      qc.invalidateQueries({ queryKey: ['claims'] });
    },
    onError: (err) => addToast(err instanceof ApiError ? err.message : 'Submit failed', 'error'),
  });

  const approveClaim = useMutation({
    mutationFn: ({ id, amountMinor }: { id: string; amountMinor: number }) =>
      apiFetch(`/claims/${id}/approve`, {
        method: 'POST',
        headers: { 'Idempotency-Key': `ui-approve-${id}` },
        body: JSON.stringify({
          approvedAmountMinor: amountMinor,
          reason: 'Verified coverage, effective dates, and supporting evidence.',
        }),
      }),
    onSuccess: () => {
      addToast('Claim approved atomically & queued for settlement', 'success');
      qc.invalidateQueries({ queryKey: ['claims'] });
      qc.invalidateQueries({ queryKey: ['settlements'] });
    },
    onError: (err) => addToast(err instanceof ApiError ? err.message : 'Approval blocked', 'error'),
  });

  const rejectClaim = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/claims/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Claim does not meet policy coverage requirements.' }),
      }),
    onSuccess: () => {
      addToast('Claim rejected', 'info');
      qc.invalidateQueries({ queryKey: ['claims'] });
    },
    onError: (err) => addToast(err instanceof ApiError ? err.message : 'Rejection failed', 'error'),
  });

  const submitAppeal = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/claims/${id}/appeals`, {
        method: 'POST',
        body: JSON.stringify({ reason: appealReason || 'Requesting secondary review with additional context.' }),
      }),
    onSuccess: () => {
      addToast('Appeal submitted', 'success');
      setAppealReason('');
      qc.invalidateQueries({ queryKey: ['claims'] });
    },
    onError: (err) => addToast(err instanceof ApiError ? err.message : 'Appeal failed', 'error'),
  });

  const role = user?.role?.name || '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102A43]">Claims & Adjudication</h1>
          <p className="text-sm text-slate-500">
            Transaction-safe claim workflow with atomic approval locks and appeal tracking.
          </p>
        </div>
        {(role === 'POLICYHOLDER' || role === 'AGENT' || role === 'ADMIN') && (
          <button
            onClick={() => setShowNew(!showNew)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#059669] hover:bg-emerald-700 text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" /> Submit New Claim
          </button>
        )}
      </div>

      {showNew && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-[#102A43]">New Claim Submission</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Active Policy</label>
              <select
                value={policyId || policies[0]?.id || ''}
                onChange={(e) => setPolicyId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                {policies
                  .filter((p) => p.status === 'ACTIVE')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.policyNumber}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Incident Date</label>
              <input
                type="date"
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Claimed Amount (USD)</label>
              <input
                type="number"
                min={1}
                value={claimedDollars}
                onChange={(e) => setClaimedDollars(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <input
                placeholder="Describe the incident (min 10 characters)..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => submitClaim.mutate()}
              className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold"
            >
              Submit Claim
            </button>
            <button
              onClick={() => setShowNew(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-600"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3.5">Claim #</th>
              <th className="px-5 py-3.5">Policy</th>
              <th className="px-5 py-3.5">Category</th>
              <th className="px-5 py-3.5">Claimed</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">Loading claims...</td></tr>
            ) : claims.length === 0 ? (
              <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">No claims found.</td></tr>
            ) : (
              claims.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-semibold text-[#102A43]">{c.claimNumber}</td>
                  <td className="px-5 py-3.5 text-slate-600">{c.policy.policyNumber}</td>
                  <td className="px-5 py-3.5">
                    <p className="font-medium">{c.category}</p>
                    <p className="text-xs text-slate-500 truncate max-w-xs">{c.description}</p>
                  </td>
                  <td className="px-5 py-3.5 font-semibold">{formatMoney(c.claimedAmountMinor)}</td>
                  <td className="px-5 py-3.5"><StatusBadge status={c.status} /></td>
                  <td className="px-5 py-3.5 text-right space-x-2">
                    {(role === 'CLAIMS_OFFICER' || role === 'ADMIN') &&
                      !['APPROVED', 'SETTLEMENT_PENDING', 'SETTLED', 'REJECTED'].includes(c.status) && (
                        <>
                          <button
                            onClick={() => approveClaim.mutate({ id: c.id, amountMinor: c.claimedAmountMinor })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            onClick={() => rejectClaim.mutate(c.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </>
                      )}
                    {role === 'POLICYHOLDER' && c.status === 'REJECTED' && (
                      <button
                        onClick={() => submitAppeal.mutate(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                      >
                        <FileWarning className="w-3.5 h-3.5" /> Appeal
                      </button>
                    )}
                    {c.settlement && (
                      <span className="inline-flex items-center gap-1 text-xs text-purple-700 font-medium">
                        <ShieldCheck className="w-3.5 h-3.5" /> {c.settlement.settlementRef}
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
