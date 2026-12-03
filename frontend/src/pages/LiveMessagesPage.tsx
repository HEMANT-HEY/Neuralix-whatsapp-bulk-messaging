import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Search } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getSocketClient } from '../lib/socket';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/EmptyState';

interface MessageReportRow {
  id: string;
  campaignName: string;
  customerName: string;
  phoneNumber: string;
  templateName: string;
  metaMessageId: string | null;
  status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
  errorReason: string | null;
  estimatedCost: number;
  actualCost: number | null;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
}

export function LiveMessagesPage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<MessageReportRow[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (status) params.set('status', status);
      const res = await apiFetch<{ total: number; items: MessageReportRow[] }>(
        `/reports/messages?${params.toString()}`,
      );
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      pushToast('error', 'Failed to load live reports', (err as Error).message);
    }
  }, [search, status, pushToast]);

  useEffect(() => {
    load();
    const s = getSocketClient();
    const onStatus = () => load();
    s.on('message:status', onStatus);
    return () => {
      s.off('message:status', onStatus);
    };
  }, [load]);

  const badgeStyle = (st: string) => {
    switch (st) {
      case 'READ':
        return 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-sky-400';
      case 'DELIVERED':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300';
      case 'FAILED':
        return 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300';
      case 'SENT':
        return 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300';
      default:
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">
          Live Message Tracking ({total})
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Real-time delivery & read statuses received strictly from Meta WhatsApp Cloud API webhooks.
        </p>
      </div>

      <div className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, phone, template, or Meta message ID..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Statuses</option>
          {['QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED'].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No messages dispatched yet"
          description="Delivery and read statuses will stream here automatically via Socket.IO as Meta webhooks arrive."
        />
      ) : (
        <div className="glass-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-blue-50/70 uppercase text-slate-500 dark:bg-slate-800">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Campaign / Template</th>
                  <th className="px-4 py-3">Message ID</th>
                  <th className="px-4 py-3">Sending Time</th>
                  <th className="px-4 py-3">Delivery</th>
                  <th className="px-4 py-3">Read Time</th>
                  <th className="px-4 py-3">Error</th>
                  <th className="px-4 py-3">Est. / Actual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-100/60 dark:divide-slate-800">
                {items.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-medium">{m.customerName}</td>
                    <td className="px-4 py-3 font-mono">{m.phoneNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{m.campaignName}</p>
                      <p className="text-slate-400">{m.templateName}</p>
                    </td>
                    <td className="px-4 py-3 font-mono">{m.metaMessageId || '—'}</td>
                    <td className="px-4 py-3">
                      {m.sentAt ? new Date(m.sentAt).toLocaleString() : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 font-semibold ${badgeStyle(m.status)}`}>
                        {m.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {m.readAt ? new Date(m.readAt).toLocaleString() : '—'}
                    </td>
                    <td className="px-4 py-3 text-red-600">{m.errorReason || '—'}</td>
                    <td className="px-4 py-3">
                      INR {m.estimatedCost.toFixed(2)} /{' '}
                      {m.actualCost !== null ? `INR ${m.actualCost.toFixed(2)}` : 'Pending'}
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

