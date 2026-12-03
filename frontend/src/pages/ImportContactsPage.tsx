import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, Download, CheckCircle2, AlertTriangle, ArrowLeft } from 'lucide-react';
import { apiFetch, downloadFile } from '../lib/api';
import { useToast } from '../context/ToastContext';

interface ParsedRow {
  rowNumber: number;
  fullName: string;
  rawPhone: string;
  normalizedPhone: string | null;
  countryCode: string | null;
  email: string | null;
  city: string | null;
  tags: string[];
  optInStatus: string;
  optInSource: string | null;
  status: 'VALID' | 'DUPLICATE_IN_FILE' | 'DUPLICATE_IN_DB' | 'INVALID_PHONE' | 'MISSING_CONSENT';
  reason: string | null;
}

interface PreviewResponse {
  fileName: string;
  summary: {
    totalRows: number;
    validCount: number;
    duplicateCount: number;
    invalidCount: number;
    missingConsentCount: number;
  };
  rows: ParsedRow[];
}

export function ImportContactsPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [requireOptIn, setRequireOptIn] = useState(true);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [result, setResult] = useState<{ importedCount: number; rejectedCount: number } | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('requireOptIn', String(requireOptIn));
      const res = await apiFetch<PreviewResponse>('/contacts/import/preview', {
        method: 'POST',
        body: formData,
      });
      setPreview(res);
      pushToast('info', 'File Parsed', `${res.summary.validCount} valid records ready for import.`);
    } catch (err) {
      pushToast('error', 'Parse Failed', (err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleCommit = async () => {
    if (!preview) return;
    setCommitting(true);
    try {
      const res = await apiFetch<{ importedCount: number; rejectedCount: number }>(
        '/contacts/import/commit',
        {
          method: 'POST',
          body: JSON.stringify({
            fileName: preview.fileName,
            rows: preview.rows,
          }),
        },
      );
      setResult(res);
      pushToast(
        'success',
        'Import Completed',
        `Imported ${res.importedCount} contact(s), ${res.rejectedCount} rejected.`,
      );
    } catch (err) {
      pushToast('error', 'Import Failed', (err as Error).message);
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            onClick={() => navigate('/contacts')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] mb-1 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Contacts
          </button>
          <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">
            Bulk Contact Import (CSV / Excel)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Validates country codes, normalizes E.164 numbers, detects duplicates, and verifies opt-in consent before importing.
          </p>
        </div>

        <button
          onClick={() =>
            downloadFile('/contacts/sample-template', 'neuralix-contacts-template.csv')
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-[#102A56] hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <Download className="h-4 w-4" />
          Download Sample CSV
        </button>
      </div>

      {/* Upload Box */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={requireOptIn}
              onChange={(e) => setRequireOptIn(e.target.checked)}
              className="h-4 w-4 accent-[#2563EB]"
            />
            Require verified marketing opt-in consent (<code className="font-mono text-xs">OPTED_IN</code>) during import
          </label>
        </div>

        <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/30 p-10 cursor-pointer hover:bg-blue-50/70 transition dark:border-slate-700 dark:bg-slate-800/30">
          <UploadCloud className="h-10 w-10 text-[#2563EB] mb-3" />
          <p className="text-sm font-semibold text-[#102A56] dark:text-white">
            {uploading ? 'Parsing and validating records...' : 'Click to upload .csv or .xlsx contact sheet'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Expected columns: customer_name, phone_number, email, city, tags, opt_in_status, opt_in_source
          </p>
          <input
            type="file"
            accept=".csv,.xlsx"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>
      </div>

      {result && (
        <div className="glass-card rounded-2xl p-5 border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            <div>
              <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                Import Complete: {result.importedCount} contact(s) imported
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                {result.rejectedCount} duplicate, invalid, or unconsented record(s) skipped.
              </p>
            </div>
          </div>
          <button
            onClick={() => navigate('/contacts')}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
          >
            View Directory
          </button>
        </div>
      )}

      {preview && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <SummaryBadge label="Total Rows" value={preview.summary.totalRows} color="slate" />
            <SummaryBadge label="Valid & Ready" value={preview.summary.validCount} color="emerald" />
            <SummaryBadge label="Duplicates" value={preview.summary.duplicateCount} color="amber" />
            <SummaryBadge label="Invalid Phone" value={preview.summary.invalidCount} color="red" />
            <SummaryBadge label="Missing Consent" value={preview.summary.missingConsentCount} color="amber" />
          </div>

          <div className="glass-card rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-blue-100/80 dark:border-slate-800 flex items-center justify-between">
              <p className="text-sm font-bold text-[#102A56] dark:text-white">
                Preview: {preview.fileName}
              </p>
              <button
                onClick={handleCommit}
                disabled={committing || preview.summary.validCount === 0}
                className="rounded-xl blue-gradient-bg px-5 py-2 text-xs font-semibold text-white shadow-glow disabled:opacity-50"
              >
                {committing
                  ? 'Importing...'
                  : `Import ${preview.summary.validCount} Valid Contact(s)`}
              </button>
            </div>

            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-xs">
                <thead className="bg-blue-50/70 uppercase text-slate-500 dark:bg-slate-800 sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5">Row</th>
                    <th className="px-4 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Raw Phone</th>
                    <th className="px-4 py-2.5">Normalized E.164</th>
                    <th className="px-4 py-2.5">Consent</th>
                    <th className="px-4 py-2.5">Validation Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-100/60 dark:divide-slate-800">
                  {preview.rows.map((r) => (
                    <tr key={r.rowNumber}>
                      <td className="px-4 py-2.5 text-slate-400">#{r.rowNumber}</td>
                      <td className="px-4 py-2.5 font-medium">{r.fullName}</td>
                      <td className="px-4 py-2.5 font-mono">{r.rawPhone || '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-[#2563EB]">
                        {r.normalizedPhone || '—'}
                      </td>
                      <td className="px-4 py-2.5">{r.optInStatus}</td>
                      <td className="px-4 py-2.5">
                        {r.status === 'VALID' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> VALID
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 font-semibold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                            <AlertTriangle className="h-3 w-3" /> {r.reason || r.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryBadge({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: 'slate' | 'emerald' | 'amber' | 'red';
}) {
  const styles = {
    slate: 'bg-white text-[#102A56] dark:bg-slate-900 dark:text-white',
    emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    red: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300',
  }[color];

  return (
    <div className={`rounded-2xl border border-blue-100/80 dark:border-slate-800 p-4 ${styles}`}>
      <p className="text-[11px] font-semibold uppercase opacity-80">{label}</p>
      <p className="text-xl font-bold mt-1">{value}</p>
    </div>
  );
}

