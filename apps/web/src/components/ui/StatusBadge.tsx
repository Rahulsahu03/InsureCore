import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: 'bg-green-50 text-green-700 border-green-200',
  VERIFIED: 'bg-green-50 text-green-700 border-green-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  PENDING_REVIEW: 'bg-amber-50 text-amber-700 border-amber-200',
  PENDING_SCAN: 'bg-amber-50 text-amber-700 border-amber-200',
  SETTLEMENT_PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  SUBMITTED: 'bg-amber-50 text-amber-700 border-amber-200',
  UNDER_REVIEW: 'bg-blue-50 text-blue-700 border-blue-200',
  ASSESSMENT: 'bg-blue-50 text-blue-700 border-blue-200',
  ASSIGNED: 'bg-blue-50 text-blue-700 border-blue-200',
  COMPLETENESS_CHECK: 'bg-blue-50 text-blue-700 border-blue-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ACCEPTED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  OVERTURNED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  FAILED: 'bg-red-50 text-red-700 border-red-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
  EXPIRED: 'bg-slate-100 text-slate-600 border-slate-200',
  DRAFT: 'bg-slate-100 text-slate-600 border-slate-200',
  SETTLED: 'bg-purple-50 text-purple-700 border-purple-200',
  COMPLETED: 'bg-purple-50 text-purple-700 border-purple-200',
  RECONCILED: 'bg-purple-50 text-purple-700 border-purple-200',
  APPEALED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
