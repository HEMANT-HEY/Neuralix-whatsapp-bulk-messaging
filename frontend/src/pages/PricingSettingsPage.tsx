import React, { useEffect, useState } from 'react';
import { Sliders, Save, Plus, Trash2, ExternalLink } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../context/ToastContext';

interface PricingRateRow {
  id: string;
  countryCode: string;
  countryName: string;
  currency: string;
  category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION' | 'SERVICE';
  unitPrice: number;
  providerRate: number;
  customerSellingPrice: number;
  effectiveDate: string;
  sourceUrl: string | null;
  lastVerifiedAt: string;
}

interface ProviderChargeRow {
  id: string;
  name: string;
  chargeType: 'PER_MESSAGE' | 'FIXED_CAMPAIGN' | 'PERCENT_MARKUP';
  amount: number;
  currency: string;
}

export function PricingSettingsPage() {
  const { pushToast } = useToast();
  const [rates, setRates] = useState<PricingRateRow[]>([]);
  const [charges, setCharges] = useState<ProviderChargeRow[]>([]);
  const [financials, setFinancials] = useState({
    totalApiExpense: 0,
    totalRevenue: 0,
    totalGrossMargin: 0,
  });

  const [newCharge, setNewCharge] = useState({
    name: '',
    chargeType: 'PER_MESSAGE' as ProviderChargeRow['chargeType'],
    amount: '0',
  });

  const load = async () => {
    try {
      const res = await apiFetch<{
        rates: PricingRateRow[];
        providerCharges: ProviderChargeRow[];
        financials: typeof financials;
      }>('/settings/pricing');
      setRates(res.rates);
      setCharges(res.providerCharges);
      setFinancials(res.financials);
    } catch (err) {
      pushToast('error', 'Failed to load pricing', (err as Error).message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveRate = async (r: PricingRateRow) => {
    try {
      await apiFetch('/settings/pricing/rates', {
        method: 'PUT',
        body: JSON.stringify({
          countryCode: r.countryCode,
          countryName: r.countryName,
          currency: r.currency,
          category: r.category,
          unitPrice: Number(r.unitPrice),
          providerRate: Number(r.providerRate),
          customerSellingPrice: Number(r.customerSellingPrice),
          effectiveDate: r.effectiveDate.slice(0, 10),
          sourceUrl: r.sourceUrl || '',
          lastVerifiedAt: new Date().toISOString(),
          isActive: true,
        }),
      });
      pushToast('success', 'Rate Saved', `Updated ${r.category} rate card.`);
      load();
    } catch (err) {
      pushToast('error', 'Save Failed', (err as Error).message);
    }
  };

  const addCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/settings/pricing/provider-charges', {
        method: 'POST',
        body: JSON.stringify({
          name: newCharge.name,
          chargeType: newCharge.chargeType,
          amount: Number(newCharge.amount),
        }),
      });
      setNewCharge({ name: '', chargeType: 'PER_MESSAGE', amount: '0' });
      pushToast('success', 'Provider Charge Added');
      load();
    } catch (err) {
      pushToast('error', 'Failed to add charge', (err as Error).message);
    }
  };

  const deleteCharge = async (id: string) => {
    await apiFetch(`/settings/pricing/provider-charges/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">
          Pricing & Profit Management
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Configure official Meta India rates (never fabricated—enter verified rates from Meta), provider charges, selling prices, and margins.
        </p>
      </div>

      {/* Profitability Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs text-slate-500">Total API Expense</p>
          <p className="text-2xl font-bold text-[#102A56] dark:text-white mt-1">
            INR {financials.totalApiExpense.toFixed(2)}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs text-slate-500">Total Customer Revenue</p>
          <p className="text-2xl font-bold text-[#2563EB] mt-1">
            INR {financials.totalRevenue.toFixed(2)}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs text-slate-500">Cumulative Gross Margin</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">
            INR {financials.totalGrossMargin.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Editable Meta Rate Table */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-bold text-[#102A56] dark:text-white flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#2563EB]" /> Editable Meta India Rate Card
          </h2>
          <a
            href="https://developers.facebook.com/docs/whatsapp/pricing"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
          >
            Meta Official Rate Card <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-blue-50/70 uppercase text-slate-500 dark:bg-slate-800">
              <tr>
                <th className="px-3 py-3">Category</th>
                <th className="px-3 py-3">Meta Unit Price (INR)</th>
                <th className="px-3 py-3">Provider Rate (INR)</th>
                <th className="px-3 py-3">Selling Price (INR)</th>
                <th className="px-3 py-3">Effective Date</th>
                <th className="px-3 py-3">Source URL</th>
                <th className="px-3 py-3 text-right">Save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-50 dark:divide-slate-800">
              {rates.map((r, idx) => (
                <tr key={r.id}>
                  <td className="px-3 py-2.5 font-bold">
                    {r.category} ({r.countryCode})
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      step="0.0001"
                      min={0}
                      value={r.unitPrice}
                      onChange={(e) =>
                        setRates((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, unitPrice: Number(e.target.value) } : x,
                          ),
                        )
                      }
                      className="w-24 rounded-lg border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      step="0.0001"
                      min={0}
                      value={r.providerRate}
                      onChange={(e) =>
                        setRates((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, providerRate: Number(e.target.value) } : x,
                          ),
                        )
                      }
                      className="w-24 rounded-lg border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      step="0.0001"
                      min={0}
                      value={r.customerSellingPrice}
                      onChange={(e) =>
                        setRates((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, customerSellingPrice: Number(e.target.value) }
                              : x,
                          ),
                        )
                      }
                      className="w-24 rounded-lg border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="date"
                      value={r.effectiveDate.slice(0, 10)}
                      onChange={(e) =>
                        setRates((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, effectiveDate: e.target.value } : x,
                          ),
                        )
                      }
                      className="rounded-lg border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="url"
                      value={r.sourceUrl || ''}
                      onChange={(e) =>
                        setRates((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, sourceUrl: e.target.value } : x,
                          ),
                        )
                      }
                      className="w-48 rounded-lg border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      onClick={() => saveRate(r)}
                      className="inline-flex items-center gap-1 rounded-lg blue-gradient-bg px-3 py-1.5 font-semibold text-white"
                    >
                      <Save className="h-3.5 w-3.5" /> Save
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Provider Charges */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-[#102A56] dark:text-white">
          Additional Provider Charges
        </h2>
        <form onSubmit={addCharge} className="flex flex-wrap gap-3">
          <input
            required
            placeholder="Charge name (e.g. BSP Routing Fee)"
            value={newCharge.name}
            onChange={(e) => setNewCharge({ ...newCharge, name: e.target.value })}
            className="flex-1 min-w-[200px] rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <select
            value={newCharge.chargeType}
            onChange={(e) =>
              setNewCharge({
                ...newCharge,
                chargeType: e.target.value as ProviderChargeRow['chargeType'],
              })
            }
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="PER_MESSAGE">Per Message</option>
            <option value="FIXED_CAMPAIGN">Fixed per Campaign</option>
          </select>
          <input
            type="number"
            step="0.01"
            min={0}
            value={newCharge.amount}
            onChange={(e) => setNewCharge({ ...newCharge, amount: e.target.value })}
            className="w-28 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl blue-gradient-bg px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </form>

        <div className="divide-y divide-blue-50 dark:divide-slate-800">
          {charges.map((c) => (
            <div key={c.id} className="py-2.5 flex items-center justify-between text-xs">
              <div>
                <span className="font-semibold">{c.name}</span> •{' '}
                <span className="text-slate-400">{c.chargeType}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold">
                  {c.currency} {c.amount.toFixed(2)}
                </span>
                <button onClick={() => deleteCharge(c.id)} className="text-red-500">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

