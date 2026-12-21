'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Upload } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/Providers';
import { API_BASE, apiFetch, ApiError } from '@/lib/api';

interface DocItem {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  createdAt: string;
  uploadedBy: { firstName: string; lastName: string };
}

export default function DocumentsPage() {
  const qc = useQueryClient();
  const { addToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data: docs = [], isLoading } = useQuery({
    queryKey: ['documents'],
    queryFn: () => apiFetch<DocItem[]>('/documents'),
  });

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      await apiFetch('/documents/upload', { method: 'POST', body: fd });
      addToast('Document uploaded & queued for verification', 'success');
      setFile(null);
      qc.invalidateQueries({ queryKey: ['documents'] });
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A43]">Secure Document Vault</h1>
        <p className="text-sm text-slate-500">
          Private storage with MIME/size validation, background scanning, and role-enforced downloads.
        </p>
      </div>

      <form
        onSubmit={handleUpload}
        className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center gap-4"
      >
        <input
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
          className="text-sm text-slate-600 flex-1"
        />
        <button
          type="submit"
          disabled={!file || uploading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          <Upload className="w-4 h-4" />
          {uploading ? 'Uploading...' : 'Upload Synthetic Document'}
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3.5">File Name</th>
              <th className="px-5 py-3.5">Type</th>
              <th className="px-5 py-3.5">Size</th>
              <th className="px-5 py-3.5">Uploaded By</th>
              <th className="px-5 py-3.5">Scan Status</th>
              <th className="px-5 py-3.5 text-right">Authorized Access</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">Loading documents...</td></tr>
            ) : docs.length === 0 ? (
              <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">No documents uploaded yet.</td></tr>
            ) : (
              docs.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-medium text-[#102A43]">{d.fileName}</td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">{d.mimeType}</td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">{(d.sizeBytes / 1024).toFixed(1)} KB</td>
                  <td className="px-5 py-3.5">{d.uploadedBy.firstName} {d.uploadedBy.lastName}</td>
                  <td className="px-5 py-3.5"><StatusBadge status={d.status} /></td>
                  <td className="px-5 py-3.5 text-right">
                    <a
                      href={`${API_BASE}/documents/${d.id}/download`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-[#2563EB]"
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </a>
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
