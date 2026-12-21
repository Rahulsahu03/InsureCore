'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/Providers';
import { apiFetch, ApiError } from '@/lib/api';

interface CustomerItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  kycStatus: string;
  riskProfile: string;
  _count: { policies: number; quotes: number; claims: number };
}

export default function CustomersPage() {
  const qc = useQueryClient();
  const { addToast } = useToast();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');

  const { data: customers = [], isLoading } = useQuery({
    queryKey: ['customers'],
    queryFn: () => apiFetch<CustomerItem[]>('/customers'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/customers', {
        method: 'POST',
        body: JSON.stringify({ firstName, lastName, email }),
      }),
    onSuccess: () => {
      addToast('Synthetic customer created & KYC verified (sandbox)', 'success');
      setFirstName('');
      setLastName('');
      setEmail('');
      qc.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (err) => addToast(err instanceof ApiError ? err.message : 'Creation failed', 'error'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A43]">Customer Management</h1>
        <p className="text-sm text-slate-500">
          Scoped to assigned customers for Agents; full view for Underwriters & Admins.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm grid sm:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">First Name</label>
          <input
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Last Name</label>
          <input
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <button
          onClick={() => createMutation.mutate()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
        >
          <UserPlus className="w-4 h-4" /> Add Customer
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3.5">Customer</th>
              <th className="px-5 py-3.5">Email</th>
              <th className="px-5 py-3.5">KYC Status</th>
              <th className="px-5 py-3.5">Risk Tier</th>
              <th className="px-5 py-3.5">Policies / Quotes / Claims</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={5} className="px-5 py-8 text-center text-slate-500">Loading customers...</td></tr>
            ) : (
              customers.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-semibold text-[#102A43]">{c.firstName} {c.lastName}</td>
                  <td className="px-5 py-3.5 text-slate-600">{c.email}</td>
                  <td className="px-5 py-3.5"><StatusBadge status={c.kycStatus} /></td>
                  <td className="px-5 py-3.5">{c.riskProfile}</td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">
                    {c._count.policies} / {c._count.quotes} / {c._count.claims}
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
