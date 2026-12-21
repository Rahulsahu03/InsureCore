'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, X } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/Providers';
import { apiFetch, ApiError, formatMoney } from '@/lib/api';

interface QuoteItem {
  id: string;
  quoteNumber: string;
  status: string;
  premiumMinor: number;
  coverageAmountMinor: number;
  deductibleMinor: number;
  eligible: boolean;
  riskTier: string;
  rejectionReason?: string | null;
  customer: { firstName: string; lastName: string; email: string };
  product: { name: string; type: string };
  coverage: { name: string };
}

export default function QuotesPage() {
  const qc = useQueryClient();
  const { addToast } = useToast();
  const [notes, setNotes] = useState('Risk and eligibility verified under active ruleset.');

  const { data: user } = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => apiFetch<{ role: { name: string } }>('/auth/me'),
  });

  const { data: quotes = [], isLoading } = useQuery({
    queryKey: ['quotes'],
    queryFn: () => apiFetch<QuoteItem[]>('/quotes'),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'APPROVED' | 'REJECTED' }) =>
      apiFetch(`/quotes/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, notes }),
      }),
    onSuccess: () => {
      addToast('Quote decision recorded', 'success');
      qc.invalidateQueries({ queryKey: ['quotes'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => addToast(err instanceof ApiError ? err.message : 'Review failed', 'error'),
  });

  const acceptMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/quotes/${id}/accept`, { method: 'POST' }),
    onSuccess: () => {
      addToast('Policy issued successfully!', 'success');
      qc.invalidateQueries({ queryKey: ['quotes'] });
      qc.invalidateQueries({ queryKey: ['policies'] });
    },
    onError: (err) => addToast(err instanceof ApiError ? err.message : 'Issuance failed', 'error'),
  });

  const role = user?.role?.name || '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102A43]">Quotes & Underwriting</h1>
          <p className="text-sm text-slate-500">
            Review server-calculated quotes, underwriting decisions, and policy issuance.
          </p>
        </div>
        {(role === 'POLICYHOLDER' || role === 'AGENT' || role === 'ADMIN') && (
          <Link
            href="/quote"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" /> New Quote
          </Link>
        )}
      </div>

      {(role === 'UNDERWRITER' || role === 'ADMIN') && (
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Underwriting Decision Notes (used for Approve/Reject actions)
          </label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3.5">Quote #</th>
              <th className="px-5 py-3.5">Applicant</th>
              <th className="px-5 py-3.5">Product</th>
              <th className="px-5 py-3.5">Coverage</th>
              <th className="px-5 py-3.5">Premium</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                  Loading quotes...
                </td>
              </tr>
            ) : quotes.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                  No quotes found.
                </td>
              </tr>
            ) : (
              quotes.map((q) => (
                <tr key={q.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-semibold text-[#102A43]">{q.quoteNumber}</td>
                  <td className="px-5 py-3.5">
                    <p className="font-medium">{q.customer.firstName} {q.customer.lastName}</p>
                    <p className="text-xs text-slate-500">{q.riskTier} Risk</p>
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="font-medium">{q.product.name}</p>
                    <p className="text-xs text-slate-500">{q.coverage.name}</p>
                  </td>
                  <td className="px-5 py-3.5">{formatMoney(q.coverageAmountMinor)}</td>
                  <td className="px-5 py-3.5 font-semibold text-[#102A43]">
                    {formatMoney(q.premiumMinor)}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={q.status} />
                  </td>
                  <td className="px-5 py-3.5 text-right space-x-2">
                    {(role === 'UNDERWRITER' || role === 'ADMIN') && q.status === 'UNDER_REVIEW' && (
                      <>
                        <button
                          onClick={() => reviewMutation.mutate({ id: q.id, decision: 'APPROVED' })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          onClick={() => reviewMutation.mutate({ id: q.id, decision: 'REJECTED' })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}
                    {q.status === 'APPROVED' && (
                      <button
                        onClick={() => acceptMutation.mutate(q.id)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold"
                      >
                        Issue Policy
                      </button>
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
