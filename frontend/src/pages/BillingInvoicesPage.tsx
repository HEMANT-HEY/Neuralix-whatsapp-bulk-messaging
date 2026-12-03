import React, { useEffect, useState } from 'react';
import { Receipt, Plus, Download, CheckCircle2 } from 'lucide-react';
import { apiFetch, downloadFile } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/EmptyState';

interface InvoiceItem {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientGstin: string | null;
  subtotal: number;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  currency: string;
  status: 'DRAFT' | 'ISSUED' | 'PAID' | 'VOID';
  issuedAt: string;
}

export function BillingInvoicesPage() {
  const { pushToast } = useToast();
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [showCreate, setShowCreate] = useState(false);

  const [clientName, setClientName] = useState('');
  const [clientGstin, setClientGstin] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [gstRate, setGstRate] = useState('18');
  const [itemDesc, setItemDesc] = useState('WhatsApp Business Campaign Messaging Services');
  const [qty, setQty] = useState('1');
  const [unitPrice, setUnitPrice] = useState('1000');

  const load = async () => {
    try {
      const res = await apiFetch<{ invoices: InvoiceItem[] }>('/billing/invoices');
      setInvoices(res.invoices);
    } catch (err) {
      pushToast('error', 'Failed to load invoices', (err as Error).message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/billing/invoices', {
        method: 'POST',
        body: JSON.stringify({
          clientName,
          clientGstin,
          clientEmail,
          gstRate: Number(gstRate),
          lineItems: [
            {
              description: itemDesc,
              quantity: Number(qty),
              unitPrice: Number(unitPrice),
            },
          ],
        }),
      });
      pushToast('success', 'Invoice Generated', 'GST invoice created successfully.');
      setShowCreate(false);
      setClientName('');
      load();
    } catch (err) {
      pushToast('error', 'Creation Failed', (err as Error).message);
    }
  };

  const markPaid = async (id: string) => {
    try {
      await apiFetch(`/billing/invoices/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'PAID' }),
      });
      pushToast('success', 'Invoice Marked Paid');
      load();
    } catch (err) {
      pushToast('error', 'Update Failed', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">Billing & GST Invoices</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Generate client invoices with itemized GST breakdowns and exportable PDF receipts.
          </p>
        </div>

        <button
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl blue-gradient-bg px-4 py-2.5 text-xs font-semibold text-white shadow-glow"
        >
          <Plus className="h-4 w-4" /> Create Manual Invoice
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="glass-card rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#102A56] dark:text-white">New GST Invoice</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Client Name</label>
              <input
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Client GSTIN (Optional)</label>
              <input
                value={clientGstin}
                onChange={(e) => setClientGstin(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Client Email</label>
              <input
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Service Description</label>
              <input
                required
                value={itemDesc}
                onChange={(e) => setItemDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Quantity</label>
              <input
                type="number"
                min={1}
                required
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Unit Price (INR)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="w-40">
            <label className="block text-xs font-semibold mb-1">GST Rate (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={gstRate}
              onChange={(e) => setGstRate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <button
            type="submit"
            className="rounded-xl blue-gradient-bg px-5 py-2 text-xs font-semibold text-white shadow-glow"
          >
            Generate Invoice
          </button>
        </form>
      )}

      {invoices.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No invoices generated yet"
          description="Create manual or campaign-linked GST invoices to track client billing."
          actionLabel="Create First Invoice"
          onAction={() => setShowCreate(true)}
        />
      ) : (
        <div className="glass-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-blue-50/70 uppercase text-slate-500 dark:bg-slate-800">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Subtotal</th>
                  <th className="px-4 py-3">GST</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-50 dark:divide-slate-800">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{inv.clientName}</p>
                      <p className="text-slate-400">{inv.clientGstin || 'No GSTIN'}</p>
                    </td>
                    <td className="px-4 py-3">
                      {inv.currency} {inv.subtotal.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      {inv.currency} {inv.gstAmount.toFixed(2)} ({inv.gstRate}%)
                    </td>
                    <td className="px-4 py-3 font-bold">
                      {inv.currency} {inv.totalAmount.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          inv.status === 'PAID'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-blue-50 text-[#2563EB]'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {inv.status !== 'PAID' && (
                          <button
                            onClick={() => markPaid(inv.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700 font-semibold"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid
                          </button>
                        )}
                        <button
                          onClick={() =>
                            downloadFile(
                              `/billing/invoices/${inv.id}/pdf`,
                              `${inv.invoiceNumber}.pdf`,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 px-2.5 py-1 font-semibold text-[#2563EB]"
                        >
                          <Download className="h-3.5 w-3.5" /> PDF
                        </button>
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

