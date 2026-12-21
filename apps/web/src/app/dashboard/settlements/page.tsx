'use client';

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, Send } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/Providers';
import { apiFetch, ApiError, formatMoney } from '@/lib/api';

interface SettlementItem {
  id: string;
  settlementRef: string;
  amountMinor: number;
  status: string;
  claim: {
    claimNumber: string;
    customer: { firstName: string; lastName: string };
    policy: { policyNumber: string };
  };
  payments: Array<{ id: string; providerRef: string; status: string }>;
}

export default function SettlementsPage() {
  const qc = useQueryClient();
  const { addToast } = useToast();

  const { data: settlements = [], isLoading } = useQuery({
    queryKey: ['settlements'],
    queryFn: () => apiFetch<SettlementItem[]>('/settlements'),
  });

  const payoutMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/settlements/${id}/payout`, {
        method: 'POST',
        headers: { 'Idempotency-Key': `ui-payout-${id}` },
      }),
    onSuccess: () => {
      addToast('Sandbox payout executed & claim settled!', 'success');
      qc.invalidateQueries({ queryKey: ['settlements'] });
      qc.invalidateQueries({ queryKey: ['claims'] });
    },
    onError: (err) => addToast(err instanceof ApiError ? err.message : 'Payout failed', 'error'),
  });

  const reconcileMutation = useMutation({
    mutationFn: (paymentId: string) =>
      apiFetch(`/settlements/payments/${paymentId}/reconcile`, { method: 'POST' }),
    onSuccess: () => {
      addToast('Payment reconciled', 'success');
      qc.invalidateQueries({ queryKey: ['settlements'] });
    },
    onError: (err) => addToast(err instanceof ApiError ? err.message : 'Reconciliation failed', 'error'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A43]">Settlements & Sandbox Payouts</h1>
        <p className="text-sm text-slate-500">
          Execute idempotent sandbox payouts and reconcile payment provider records.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3.5">Settlement Ref</th>
              <th className="px-5 py-3.5">Claim / Policy</th>
              <th className="px-5 py-3.5">Payee</th>
              <th className="px-5 py-3.5">Amount</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">Loading settlements...</td></tr>
            ) : settlements.length === 0 ? (
              <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">No settlements found.</td></tr>
            ) : (
              settlements.map((s) => {
                const latestPay = s.payments[0];
                return (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-semibold text-[#102A43]">{s.settlementRef}</td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium">{s.claim.claimNumber}</p>
                      <p className="text-xs text-slate-500">{s.claim.policy.policyNumber}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      {s.claim.customer.firstName} {s.claim.customer.lastName}
                    </td>
                    <td className="px-5 py-3.5 font-bold text-[#102A43]">{formatMoney(s.amountMinor)}</td>
                    <td className="px-5 py-3.5"><StatusBadge status={s.status} /></td>
                    <td className="px-5 py-3.5 text-right space-x-2">
                      {s.status === 'PENDING' && (
                        <button
                          onClick={() => payoutMutation.mutate(s.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#059669] hover:bg-emerald-700 text-white text-xs font-semibold"
                        >
                          <Send className="w-3.5 h-3.5" /> Execute Sandbox Payout
                        </button>
                      )}
                      {latestPay && latestPay.status === 'SUCCEEDED' && (
                        <button
                          onClick={() => reconcileMutation.mutate(latestPay.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold"
                        >
                          <CheckCheck className="w-3.5 h-3.5" /> Reconcile
                        </button>
                      )}
                      {latestPay && latestPay.status === 'RECONCILED' && (
                        <span className="text-xs text-purple-700 font-semibold">
                          Reconciled ({latestPay.providerRef})
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
