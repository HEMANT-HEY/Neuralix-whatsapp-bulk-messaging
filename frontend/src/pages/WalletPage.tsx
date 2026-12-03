import React, { useEffect, useState } from 'react';
import { Wallet, PlusCircle, ArrowUpRight, ArrowDownLeft, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AnimatedCounter } from '../components/AnimatedCounter';

interface WalletTx {
  id: string;
  type: 'CREDIT' | 'DEBIT' | 'REFUND' | 'ADJUSTMENT';
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceNo: string | null;
  description: string;
  createdAt: string;
  campaign?: { id: string; name: string } | null;
}

export function WalletPage() {
  const { refreshMe } = useAuth();
  const { pushToast } = useToast();
  const [balance, setBalance] = useState(0);
  const [minBalance, setMinBalance] = useState(500);
  const [currency, setCurrency] = useState('INR');
  const [transactions, setTransactions] = useState<WalletTx[]>([]);

  const [amount, setAmount] = useState('1000');
  const [referenceNo, setReferenceNo] = useState('');
  const [description, setDescription] = useState('Admin Wallet Recharge');
  const [submitting, setSubmitting] = useState(false);

  const loadWallet = async () => {
    try {
      const res = await apiFetch<{
        balance: number;
        minimumBalance: number;
        currency: string;
        transactions: WalletTx[];
      }>('/billing/wallet');
      setBalance(res.balance);
      setMinBalance(res.minimumBalance);
      setCurrency(res.currency);
      setTransactions(res.transactions);
    } catch (err) {
      pushToast('error', 'Failed to load wallet', (err as Error).message);
    }
  };

  useEffect(() => {
    loadWallet();
  }, []);

  const handleRecharge = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/billing/wallet/recharge', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(amount),
          referenceNo,
          description,
        }),
      });
      pushToast('success', 'Wallet Recharged', `Added ${currency} ${Number(amount).toFixed(2)}.`);
      setReferenceNo('');
      await Promise.all([loadWallet(), refreshMe()]);
    } catch (err) {
      pushToast('error', 'Recharge Failed', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">Wallet & Credit Ledger</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Transactional wallet balance with atomic campaign debit protection and recharge audit trail.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl navy-gradient-bg p-6 text-white shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-blue-200">Available Balance</span>
              <Wallet className="h-5 w-5 text-sky-300" />
            </div>
            <p className="mt-3 text-4xl font-bold">
              <AnimatedCounter value={balance} decimals={2} prefix={`${currency} `} />
            </p>
          </div>

          <div className="mt-6 pt-4 border-t border-white/15 text-xs text-blue-100 flex items-center justify-between">
            <span>Minimum Wallet Threshold</span>
            <span className="font-semibold">
              {currency} {minBalance.toFixed(2)}
            </span>
          </div>

          {balance < minBalance && (
            <div className="mt-3 rounded-xl bg-amber-500/20 border border-amber-300/30 p-2.5 text-xs flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
              <span>Balance is below minimum threshold. Recharge before launching campaigns.</span>
            </div>
          )}
        </div>

        <form onSubmit={handleRecharge} className="lg:col-span-2 glass-card rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#102A56] dark:text-white flex items-center gap-2">
            <PlusCircle className="h-4 w-4 text-[#2563EB]" /> Add Wallet Credit
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Amount ({currency})</label>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reference / UTR No.</label>
              <input
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="NEFT / UPI / Razorpay ID"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Notes</label>
              <input
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl blue-gradient-bg px-5 py-2.5 text-xs font-semibold text-white shadow-glow disabled:opacity-60"
          >
            {submitting ? 'Processing...' : 'Credit Wallet'}
          </button>
        </form>
      </div>

      {/* Transaction History */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-blue-100 dark:border-slate-800">
          <h3 className="text-sm font-bold text-[#102A56] dark:text-white">
            Transaction & Recharge History
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-blue-50/70 uppercase text-slate-500 dark:bg-slate-800">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Balance After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-50 dark:divide-slate-800">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No wallet transactions yet.
                  </td>
                </tr>
              ) : (
                transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(t.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                          t.type === 'CREDIT' || t.type === 'REFUND'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {t.type === 'CREDIT' ? (
                          <ArrowDownLeft className="h-3 w-3" />
                        ) : (
                          <ArrowUpRight className="h-3 w-3" />
                        )}
                        {t.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium">{t.description}</td>
                    <td className="px-4 py-3 font-mono">{t.referenceNo || '—'}</td>
                    <td className="px-4 py-3 font-semibold">
                      {currency} {t.amount.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      {currency} {t.balanceAfter.toFixed(2)}
                    </td>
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

