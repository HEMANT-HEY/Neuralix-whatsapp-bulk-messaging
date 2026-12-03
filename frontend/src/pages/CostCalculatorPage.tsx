import React, { useEffect, useState } from 'react';
import { Calculator, Info, ExternalLink } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface CalcResult {
  isEstimate: boolean;
  disclaimer: string;
  currency: string;
  category: string;
  recipientsCount: number;
  metaRatePerMessage: number;
  providerRatePerMessage: number;
  platformFee: number;
  gstPercentage: number;
  metaEstimatedCost: number;
  providerEstimatedCost: number;
  platformEstimatedFee: number;
  subtotal: number;
  gstAmount: number;
  totalEstimatedCost: number;
  estimatedCostPerMessage: number;
  estimatedCustomerBilling: number;
  estimatedGrossMargin: number;
  rateCardMetadata: {
    effectiveDate: string | null;
    sourceUrl: string | null;
    lastVerifiedAt: string | null;
    isConfigured: boolean;
  };
}

export function CostCalculatorPage() {
  const [category, setCategory] = useState<'MARKETING' | 'UTILITY' | 'AUTHENTICATION' | 'SERVICE'>(
    'MARKETING',
  );
  const [recipientsCount, setRecipientsCount] = useState(500);
  const [metaRate, setMetaRate] = useState('');
  const [providerRate, setProviderRate] = useState('');
  const [platformFee, setPlatformFee] = useState('');
  const [gstPct, setGstPct] = useState('');
  const [result, setResult] = useState<CalcResult | null>(null);

  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<CalcResult>('/calculator/estimate', {
          method: 'POST',
          body: JSON.stringify({
            category,
            recipientsCount,
            ...(metaRate !== '' ? { overrideMetaRate: Number(metaRate) } : {}),
            ...(providerRate !== '' ? { overrideProviderRate: Number(providerRate) } : {}),
            ...(platformFee !== '' ? { overridePlatformFee: Number(platformFee) } : {}),
            ...(gstPct !== '' ? { overrideGstPercentage: Number(gstPct) } : {}),
          }),
        });
        setResult(res);
      } catch {
        // ignore transient typing error
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [category, recipientsCount, metaRate, providerRate, platformFee, gstPct]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">
          Real-Time WhatsApp Campaign Cost Calculator
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Interactive estimate using your admin-configured Meta India rate card, provider charges, Neuralix fee, and GST.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Inputs */}
        <div className="lg:col-span-2 glass-card rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#102A56] dark:text-white flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[#2563EB]" /> Calculator Inputs
          </h2>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Message Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as typeof category)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="MARKETING">Marketing</option>
              <option value="UTILITY">Utility</option>
              <option value="AUTHENTICATION">Authentication</option>
              <option value="SERVICE">Service</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Number of Recipients</label>
            <input
              type="number"
              min={0}
              value={recipientsCount}
              onChange={(e) => setRecipientsCount(Math.max(0, Number(e.target.value)))}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Meta Rate / Msg ({result?.metaRatePerMessage ?? 0} default)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                placeholder={String(result?.metaRatePerMessage ?? 0)}
                value={metaRate}
                onChange={(e) => setMetaRate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Provider Fee / Msg ({result?.providerRatePerMessage ?? 0})
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                placeholder={String(result?.providerRatePerMessage ?? 0)}
                value={providerRate}
                onChange={(e) => setProviderRate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Platform Fee Override</label>
              <input
                type="number"
                step="0.01"
                min={0}
                placeholder={String(result?.platformFee ?? 0)}
                value={platformFee}
                onChange={(e) => setPlatformFee(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                GST % ({result?.gstPercentage ?? 18}%)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                placeholder={String(result?.gstPercentage ?? 18)}
                value={gstPct}
                onChange={(e) => setGstPct(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          {result?.rateCardMetadata.sourceUrl && (
            <a
              href={result.rateCardMetadata.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Official Meta Pricing Reference <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {/* Breakdown */}
        <div className="lg:col-span-3 glass-card rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#102A56] dark:text-white">
              Estimated Cost Breakdown
            </h2>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              ESTIMATE ONLY
            </span>
          </div>

          {result && (
            <>
              <div className="space-y-3 text-sm">
                <LineItem
                  label={`Meta Estimated Charges (${result.recipientsCount} × ${result.currency} ${result.metaRatePerMessage})`}
                  value={`${result.currency} ${result.metaEstimatedCost.toFixed(2)}`}
                />
                <LineItem
                  label={`Provider Charges (${result.recipientsCount} × ${result.currency} ${result.providerRatePerMessage})`}
                  value={`${result.currency} ${result.providerEstimatedCost.toFixed(2)}`}
                />
                <LineItem
                  label="Neuralix Platform Charges"
                  value={`${result.currency} ${result.platformEstimatedFee.toFixed(2)}`}
                />
                <LineItem label="Subtotal" value={`${result.currency} ${result.subtotal.toFixed(2)}`} bold />
                <LineItem
                  label={`GST (${result.gstPercentage}%)`}
                  value={`${result.currency} ${result.gstAmount.toFixed(2)}`}
                />
              </div>

              <div className="rounded-2xl blue-gradient-bg p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-glow">
                <div>
                  <p className="text-xs uppercase tracking-wider text-blue-100">
                    Total Estimated Client Cost
                  </p>
                  <p className="text-3xl font-bold mt-1">
                    {result.currency} {result.totalEstimatedCost.toFixed(2)}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-blue-100">Estimated Cost Per Message</p>
                  <p className="text-lg font-bold">
                    {result.currency} {result.estimatedCostPerMessage.toFixed(4)}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-blue-50/70 dark:bg-slate-800 p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
                <Info className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
                <span>{result.disclaimer}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function LineItem({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-blue-50 dark:border-slate-800">
      <span className={bold ? 'font-bold text-[#102A56] dark:text-white' : 'text-slate-600 dark:text-slate-300'}>
        {label}
      </span>
      <span className={bold ? 'font-bold text-[#102A56] dark:text-white' : 'font-semibold'}>
        {value}
      </span>
    </div>
  );
}

