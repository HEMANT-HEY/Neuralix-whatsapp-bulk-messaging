import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Send, Search, Eye, Play, Pause, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/EmptyState';
import { TableSkeleton } from '../components/Skeleton';

interface CampaignRow {
  id: string;
  name: string;
  category: string;
  status: string;
  templateName: string;
  totalRecipients: number;
  eligibleRecipients: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  estimatedTotalCost: string | number;
  actualTotalCost: string | number;
  createdAt: string;
}

export function CampaignListPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (status) params.set('status', status);
      const res = await apiFetch<{ campaigns: CampaignRow[] }>(`/campaigns?${params.toString()}`);
      setCampaigns(res.campaigns);
    } catch (err) {
      pushToast('error', 'Failed to load campaigns', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [search, status, pushToast]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const handleAction = async (id: string, action: 'launch' | 'pause' | 'resume' | 'cancel') => {
    try {
      await apiFetch(`/campaigns/${id}/${action}`, { method: 'POST' });
      pushToast('success', 'Campaign Updated', `Action "${action}" executed.`);
      load();
    } catch (err) {
      pushToast('error', `Failed to ${action}`, (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">WhatsApp Campaigns</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Monitor campaign lifecycle, BullMQ dispatch progress, and estimated vs actual spend.
          </p>
        </div>

        <button
          onClick={() => navigate('/campaigns/new')}
          className="inline-flex items-center gap-1.5 rounded-xl blue-gradient-bg px-4 py-2.5 text-xs font-semibold text-white shadow-glow"
        >
          <Plus className="h-4 w-4" /> Create Campaign
        </button>
      </div>

      <div className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search campaigns..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Statuses</option>
          {['DRAFT', 'SCHEDULED', 'QUEUED', 'PROCESSING', 'COMPLETED', 'PAUSED', 'CANCELLED', 'FAILED'].map(
            (s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ),
          )}
        </select>
      </div>

      {loading ? (
        <TableSkeleton />
      ) : campaigns.length === 0 ? (
        <EmptyState
          icon={Send}
          title="No campaigns created yet"
          description="Use the 5-step campaign builder to select an opted-in audience, pick an approved template, and estimate Meta costs."
          actionLabel="Create Campaign"
          onAction={() => navigate('/campaigns/new')}
        />
      ) : (
        <div className="glass-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-blue-50/70 text-xs font-semibold uppercase text-slate-500 dark:bg-slate-800/70">
                <tr>
                  <th className="px-4 py-3.5">Campaign</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Recipients</th>
                  <th className="px-4 py-3.5">Sent / Delivered / Read</th>
                  <th className="px-4 py-3.5">Est. vs Actual Cost</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-100/60 dark:divide-slate-800">
                {campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-blue-50/30 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#102A56] dark:text-white">{c.name}</p>
                      <p className="text-xs text-slate-400">
                        {c.category} • {c.templateName}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#2563EB] dark:bg-blue-950/60 dark:text-sky-400">
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {c.eligibleRecipients} / {c.totalRecipients}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {c.sentCount} / <span className="text-emerald-600">{c.deliveredCount}</span> /{' '}
                      <span className="text-blue-600">{c.readCount}</span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      INR {Number(c.estimatedTotalCost).toFixed(2)} /{' '}
                      <strong>INR {Number(c.actualTotalCost).toFixed(2)}</strong>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => navigate(`/campaigns/${c.id}`)}
                          title="View Details"
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-blue-50 hover:text-[#2563EB]"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {(c.status === 'DRAFT' || c.status === 'SCHEDULED') && (
                          <button
                            onClick={() => handleAction(c.id, 'launch')}
                            title="Launch"
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                          >
                            <Play className="h-4 w-4" />
                          </button>
                        )}
                        {c.status === 'PROCESSING' && (
                          <button
                            onClick={() => handleAction(c.id, 'pause')}
                            title="Pause"
                            className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50"
                          >
                            <Pause className="h-4 w-4" />
                          </button>
                        )}
                        {c.status === 'PAUSED' && (
                          <button
                            onClick={() => handleAction(c.id, 'resume')}
                            title="Resume"
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                          >
                            <Play className="h-4 w-4" />
                          </button>
                        )}
                        {!['COMPLETED', 'CANCELLED'].includes(c.status) && (
                          <button
                            onClick={() => handleAction(c.id, 'cancel')}
                            title="Cancel"
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                          >
                            <XCircle className="h-4 w-4" />
                          </button>
                        )}
                      </div>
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

