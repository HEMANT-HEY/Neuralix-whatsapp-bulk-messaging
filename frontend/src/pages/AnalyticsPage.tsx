import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import { apiFetch, downloadFile } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/EmptyState';

interface AnalyticsSummary {
  totalRecipients: number;
  totalQueued: number;
  totalSent: number;
  totalDelivered: number;
  totalRead: number;
  totalFailed: number;
  deliveryRate: number;
  readRate: number;
  actualApiCharges: number;
  totalCustomerBilling: number;
  grossMargin: number;
}

interface AnalyticsCampaign {
  id: string;
  name: string;
  category: string;
  status: string;
  totalRecipients: number;
  queuedCount: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  deliveryRate: number;
  readRate: number;
  estimatedTotalCost: number;
  actualTotalCost: number;
  customerBilledAmount: number;
  grossMargin: number;
}

export function AnalyticsPage() {
  const { pushToast } = useToast();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [campaigns, setCampaigns] = useState<AnalyticsCampaign[]>([]);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const res = await apiFetch<{ summary: AnalyticsSummary; campaigns: AnalyticsCampaign[] }>(
        `/reports/analytics?${params.toString()}`,
      );
      setSummary(res.summary);
      setCampaigns(res.campaigns);
    } catch (err) {
      pushToast('error', 'Failed to load analytics', (err as Error).message);
    }
  }, [from, to, pushToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">
            Campaign Reports & Profitability
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Export delivery rates, read rates, actual API spend, customer billing, and gross margins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            onClick={() => downloadFile('/reports/campaigns/export?format=csv', 'neuralix-report.csv')}
            className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            onClick={() => downloadFile('/reports/campaigns/export?format=xlsx', 'neuralix-report.xlsx')}
            className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> Excel
          </button>
          <button
            onClick={() => downloadFile('/reports/campaigns/export?format=pdf', 'neuralix-report.pdf')}
            className="inline-flex items-center gap-1 rounded-xl blue-gradient-bg px-3.5 py-2 text-xs font-semibold text-white shadow-glow"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <Stat label="Recipients" value={String(summary.totalRecipients)} />
          <Stat label="Delivery Rate" value={`${summary.deliveryRate}%`} />
          <Stat label="Read Rate" value={`${summary.readRate}%`} />
          <Stat label="Actual API Cost" value={`INR ${summary.actualApiCharges.toFixed(2)}`} />
          <Stat label="Customer Billing" value={`INR ${summary.totalCustomerBilling.toFixed(2)}`} />
          <Stat label="Gross Margin" value={`INR ${summary.grossMargin.toFixed(2)}`} />
        </div>
      )}

      {campaigns.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No campaign analytics data"
          description="Run a campaign to inspect delivery funnel metrics and actual vs estimated margins."
        />
      ) : (
        <div className="glass-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-blue-50/70 uppercase text-slate-500 dark:bg-slate-800">
                <tr>
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Recip / Sent / Deliv / Read / Fail</th>
                  <th className="px-4 py-3">Delivery %</th>
                  <th className="px-4 py-3">Read %</th>
                  <th className="px-4 py-3">Est. Cost</th>
                  <th className="px-4 py-3">Actual Cost</th>
                  <th className="px-4 py-3">Billing</th>
                  <th className="px-4 py-3">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-50 dark:divide-slate-800">
                {campaigns.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-semibold">{c.name}</td>
                    <td className="px-4 py-3">
                      {c.totalRecipients} / {c.sentCount} / {c.deliveredCount} / {c.readCount} /{' '}
                      {c.failedCount}
                    </td>
                    <td className="px-4 py-3">{c.deliveryRate}%</td>
                    <td className="px-4 py-3">{c.readRate}%</td>
                    <td className="px-4 py-3">INR {c.estimatedTotalCost.toFixed(2)}</td>
                    <td className="px-4 py-3">INR {c.actualTotalCost.toFixed(2)}</td>
                    <td className="px-4 py-3">INR {c.customerBilledAmount.toFixed(2)}</td>
                    <td className="px-4 py-3 font-bold text-emerald-600">
                      INR {c.grossMargin.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass-card rounded-2xl p-4">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className="text-lg font-bold text-[#102A56] dark:text-white mt-1">{value}</p>
    </div>
  );
}

