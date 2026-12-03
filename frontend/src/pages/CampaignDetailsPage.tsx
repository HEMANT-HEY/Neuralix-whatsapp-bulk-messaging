import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Play, Pause, RotateCcw, XCircle, Download } from 'lucide-react';
import { apiFetch, downloadFile } from '../lib/api';
import { getSocketClient } from '../lib/socket';
import { useToast } from '../context/ToastContext';

interface CampaignDetail {
  id: string;
  name: string;
  description: string | null;
  category: string;
  status: string;
  templateName: string;
  templateLanguage: string;
  totalRecipients: number;
  eligibleRecipients: number;
  excludedOptOutCount: number;
  queuedCount: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  estimatedMetaCost: string | number;
  estimatedProviderCost: string | number;
  estimatedPlatformFee: string | number;
  estimatedGst: string | number;
  estimatedTotalCost: string | number;
  actualMetaCost: string | number;
  actualProviderCost: string | number;
  actualPlatformFee: string | number;
  actualGst: string | number;
  actualTotalCost: string | number;
  customerBilledAmount: string | number;
  grossMargin: string | number;
  messages: Array<{
    id: string;
    customerName: string;
    phoneE164: string;
    status: string;
    metaMessageId: string | null;
    errorReason: string | null;
    sentAt: string | null;
    deliveredAt: string | null;
    readAt: string | null;
  }>;
}

export function CampaignDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [campaign, setCampaign] = useState<CampaignDetail | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiFetch<{ campaign: CampaignDetail }>(`/campaigns/${id}`);
      setCampaign(res.campaign);
    } catch (err) {
      pushToast('error', 'Failed to load campaign', (err as Error).message);
    }
  }, [id, pushToast]);

  useEffect(() => {
    load();
    if (!id) return;
    const s = getSocketClient();
    s.emit('subscribe:campaign', id);
    const onUpdate = () => load();
    s.on('campaign:progress', onUpdate);
    s.on('message:status', onUpdate);
    return () => {
      s.emit('unsubscribe:campaign', id);
      s.off('campaign:progress', onUpdate);
      s.off('message:status', onUpdate);
    };
  }, [id, load]);

  const act = async (action: string) => {
    if (!id) return;
    try {
      await apiFetch(`/campaigns/${id}/${action}`, { method: 'POST' });
      pushToast('success', 'Action Executed', `Campaign ${action} completed.`);
      load();
    } catch (err) {
      pushToast('error', 'Action Failed', (err as Error).message);
    }
  };

  if (!campaign) {
    return <div className="glass-card rounded-2xl p-8 text-sm text-slate-500">Loading campaign...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            onClick={() => navigate('/campaigns')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] mb-1 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Campaigns
          </button>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">{campaign.name}</h1>
            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#2563EB]">
              {campaign.status}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {campaign.category} • Template: {campaign.templateName} ({campaign.templateLanguage}) •{' '}
            {campaign.excludedOptOutCount} opt-out excluded
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(campaign.status === 'DRAFT' || campaign.status === 'SCHEDULED') && (
            <button
              onClick={() => act('launch')}
              className="inline-flex items-center gap-1.5 rounded-xl blue-gradient-bg px-4 py-2 text-xs font-semibold text-white"
            >
              <Play className="h-3.5 w-3.5" /> Launch Now
            </button>
          )}
          {campaign.status === 'PROCESSING' && (
            <button
              onClick={() => act('pause')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-white"
            >
              <Pause className="h-3.5 w-3.5" /> Pause
            </button>
          )}
          {campaign.status === 'PAUSED' && (
            <button
              onClick={() => act('resume')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
            >
              <Play className="h-3.5 w-3.5" /> Resume
            </button>
          )}
          {campaign.failedCount > 0 && (
            <button
              onClick={() => act('retry-failed')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#2563EB]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Retry Failed
            </button>
          )}
          {!['COMPLETED', 'CANCELLED'].includes(campaign.status) && (
            <button
              onClick={() => act('cancel')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600"
            >
              <XCircle className="h-3.5 w-3.5" /> Cancel
            </button>
          )}
          <button
            onClick={() =>
              downloadFile(
                `/reports/campaigns/export?format=pdf&campaignId=${campaign.id}`,
                `campaign-${campaign.id}.pdf`,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" /> Export PDF
          </button>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <Metric label="Eligible" value={campaign.eligibleRecipients} />
        <Metric label="Sent" value={campaign.sentCount} />
        <Metric label="Delivered" value={campaign.deliveredCount} />
        <Metric label="Read" value={campaign.readCount} />
        <Metric label="Failed" value={campaign.failedCount} />
      </div>

      {/* Estimated vs Actual Cost Comparison */}
      <div className="glass-card rounded-2xl p-6">
        <h2 className="text-base font-bold text-[#102A56] dark:text-white mb-4">
          Estimated vs Actual Cost Comparison
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400 border-b border-blue-100 dark:border-slate-800">
              <tr>
                <th className="py-2">Component</th>
                <th className="py-2">Estimated</th>
                <th className="py-2">Actual (From Webhook Events)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-50 dark:divide-slate-800 text-xs">
              <tr>
                <td className="py-2.5">Meta API Charges</td>
                <td>INR {Number(campaign.estimatedMetaCost).toFixed(2)}</td>
                <td>INR {Number(campaign.actualMetaCost).toFixed(2)}</td>
              </tr>
              <tr>
                <td className="py-2.5">Provider Charges</td>
                <td>INR {Number(campaign.estimatedProviderCost).toFixed(2)}</td>
                <td>INR {Number(campaign.actualProviderCost).toFixed(2)}</td>
              </tr>
              <tr>
                <td className="py-2.5">Platform Fee</td>
                <td>INR {Number(campaign.estimatedPlatformFee).toFixed(2)}</td>
                <td>INR {Number(campaign.actualPlatformFee).toFixed(2)}</td>
              </tr>
              <tr>
                <td className="py-2.5">GST</td>
                <td>INR {Number(campaign.estimatedGst).toFixed(2)}</td>
                <td>INR {Number(campaign.actualGst).toFixed(2)}</td>
              </tr>
              <tr className="font-bold text-sm">
                <td className="py-3">Total Cost</td>
                <td>INR {Number(campaign.estimatedTotalCost).toFixed(2)}</td>
                <td className="text-[#2563EB]">INR {Number(campaign.actualTotalCost).toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Message Dispatch Log */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-blue-100 dark:border-slate-800">
          <h3 className="text-sm font-bold text-[#102A56] dark:text-white">
            Message Delivery Log ({campaign.messages.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-blue-50/70 dark:bg-slate-800 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Meta Message ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Error Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-50 dark:divide-slate-800">
              {campaign.messages.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No messages queued yet. Launch the campaign once WhatsApp Cloud API is connected.
                  </td>
                </tr>
              ) : (
                campaign.messages.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 font-medium">{m.customerName}</td>
                    <td className="px-4 py-2.5 font-mono">{m.phoneE164}</td>
                    <td className="px-4 py-2.5 font-mono">{m.metaMessageId || '—'}</td>
                    <td className="px-4 py-2.5 font-semibold">{m.status}</td>
                    <td className="px-4 py-2.5 text-red-600">{m.errorReason || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="glass-card rounded-2xl p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-xl font-bold text-[#102A56] dark:text-white mt-1">{value}</p>
    </div>
  );
}

