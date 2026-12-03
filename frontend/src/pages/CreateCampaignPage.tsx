import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Rocket,
  ShieldCheck,
  AlertTriangle,
  Users,
  FileText,
  Calculator,
  Calendar,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { MessageTemplate } from './TemplatesPage';

interface ContactSummary {
  id: string;
  fullName: string;
  phoneE164: string;
  optInStatus: string;
}

interface TagSummary {
  id: string;
  name: string;
  _count?: { contacts: number };
}

interface CostEstimate {
  isEstimate: boolean;
  disclaimer: string;
  currency: string;
  recipientsCount: number;
  metaEstimatedCost: number;
  providerEstimatedCost: number;
  platformEstimatedFee: number;
  subtotal: number;
  gstPercentage: number;
  gstAmount: number;
  totalEstimatedCost: number;
  estimatedCostPerMessage: number;
  rateCardMetadata: { isConfigured: boolean; sourceUrl: string | null };
}

const STEPS = [
  'Campaign Details',
  'Select Audience',
  'Message Template',
  'Cost Estimation',
  'Review & Launch',
];

export function CreateCampaignPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'MARKETING' | 'UTILITY' | 'AUTHENTICATION' | 'SERVICE'>(
    'MARKETING',
  );
  const [scheduledAt, setScheduledAt] = useState('');

  const [audienceMode, setAudienceMode] = useState<'ALL' | 'TAGS' | 'SELECTED'>('ALL');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [excludeUnsubscribed, setExcludeUnsubscribed] = useState(true);

  const [contacts, setContacts] = useState<ContactSummary[]>([]);
  const [tags, setTags] = useState<TagSummary[]>([]);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [whatsappStatus, setWhatsappStatus] = useState<{
    status: string;
    sandboxMode: boolean;
    messagingLimitTier: string | null;
  } | null>(null);

  const [templateId, setTemplateId] = useState('');
  const [variables, setVariables] = useState<string[]>([]);
  const [headerMediaUrl, setHeaderMediaUrl] = useState('');
  const [estimate, setEstimate] = useState<CostEstimate | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch<{ items: ContactSummary[] }>('/contacts?pageSize=100'),
      apiFetch<{ tags: TagSummary[] }>('/contacts/tags'),
      apiFetch<{ templates: MessageTemplate[] }>('/templates'),
      apiFetch<{ account: { status: string; sandboxMode: boolean; messagingLimitTier: string | null } | null }>(
        '/whatsapp/account',
      ),
    ])
      .then(([cRes, tRes, tplRes, waRes]) => {
        setContacts(cRes.items);
        setTags(tRes.tags);
        setTemplates(tplRes.templates);
        if (tplRes.templates.length > 0) setTemplateId(tplRes.templates[0].id);
        setWhatsappStatus(waRes.account);
      })
      .catch((err) => pushToast('error', 'Failed to load campaign setup', err.message));
  }, [pushToast]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === templateId) || null,
    [templates, templateId],
  );

  useEffect(() => {
    if (selectedTemplate) {
      setVariables(Array.from({ length: selectedTemplate.variableCount }, () => ''));
      setCategory(selectedTemplate.category);
    }
  }, [selectedTemplate]);

  const estimatedRecipientCount = useMemo(() => {
    if (audienceMode === 'SELECTED') return selectedContactIds.length;
    if (audienceMode === 'TAGS') {
      return tags
        .filter((t) => selectedTags.includes(t.name))
        .reduce((sum, t) => sum + (t._count?.contacts ?? 0), 0);
    }
    return excludeUnsubscribed
      ? contacts.filter((c) => c.optInStatus === 'OPTED_IN').length
      : contacts.length;
  }, [audienceMode, selectedContactIds, selectedTags, tags, contacts, excludeUnsubscribed]);

  useEffect(() => {
    if (step >= 3) {
      apiFetch<CostEstimate>('/calculator/estimate', {
        method: 'POST',
        body: JSON.stringify({
          category,
          recipientsCount: estimatedRecipientCount,
        }),
      })
        .then(setEstimate)
        .catch(() => {});
    }
  }, [step, category, estimatedRecipientCount]);

  const handleCreate = async (launchNow: boolean) => {
    setSubmitting(true);
    try {
      const payload = {
        name,
        description,
        category,
        templateId,
        templateVariables: variables,
        headerMediaUrl: headerMediaUrl || undefined,
        headerMediaType: selectedTemplate?.headerType,
        audienceMode,
        tagNames: selectedTags,
        contactIds: selectedContactIds,
        excludeUnsubscribed,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      };

      const res = await apiFetch<{ campaign: { id: string } }>('/campaigns', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (launchNow && !scheduledAt) {
        try {
          await apiFetch(`/campaigns/${res.campaign.id}/launch`, { method: 'POST' });
          pushToast('success', 'Campaign Queued', 'Messages have been added to BullMQ dispatch queue.');
        } catch (launchErr) {
          pushToast(
            'warning',
            'Campaign Saved as Draft',
            (launchErr as Error).message,
          );
        }
      } else {
        pushToast(
          'success',
          scheduledAt ? 'Campaign Scheduled' : 'Draft Saved',
          'Campaign saved successfully.',
        );
      }
      navigate(`/campaigns/${res.campaign.id}`);
    } catch (err) {
      pushToast('error', 'Failed to create campaign', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">Create WhatsApp Campaign</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          5-step guided campaign builder with consent enforcement and real-time Meta cost estimation.
        </p>
      </div>

      {/* Stepper */}
      <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => idx <= step && setStep(idx)}
            className={`flex items-center gap-2 text-xs font-semibold transition ${
              idx === step
                ? 'text-[#2563EB] dark:text-sky-400'
                : idx < step
                  ? 'text-emerald-600'
                  : 'text-slate-400'
            }`}
          >
            <span
              className={`h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-bold ${
                idx === step
                  ? 'blue-gradient-bg text-white'
                  : idx < step
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
              }`}
            >
              {idx < step ? '✓' : idx + 1}
            </span>
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Step Content */}
      <div className="glass-card rounded-2xl p-6 space-y-6">
        {step === 0 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-lg font-bold text-[#102A56] dark:text-white">Step 1: Campaign Details</h2>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Campaign Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Diwali VIP Offer 2026"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Internal notes about campaign objective..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                <label className="block text-xs font-semibold mb-1.5">
                  Schedule for Future (Optional)
                </label>
                <div className="relative">
                  <Calendar className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <h2 className="text-lg font-bold text-[#102A56] dark:text-white">Step 2: Select Audience</h2>
              <button
                type="button"
                onClick={() => navigate('/contacts/import')}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                + Upload new contact list
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { key: 'ALL', title: 'All Eligible Contacts', desc: 'Include entire contact list' },
                { key: 'TAGS', title: 'Filter by Tags', desc: 'Target specific segments' },
                { key: 'SELECTED', title: 'Specific Contacts', desc: 'Handpick individual customers' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setAudienceMode(opt.key as typeof audienceMode)}
                  className={`rounded-2xl border-2 p-4 text-left transition ${
                    audienceMode === opt.key
                      ? 'border-[#2563EB] bg-blue-50/60 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <p className="text-sm font-bold text-[#102A56] dark:text-white">{opt.title}</p>
                  <p className="text-xs text-slate-500 mt-1">{opt.desc}</p>
                </button>
              ))}
            </div>

            {audienceMode === 'TAGS' && (
              <div className="flex flex-wrap gap-2">
                {tags.map((t) => {
                  const active = selectedTags.includes(t.name);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setSelectedTags((prev) =>
                          active ? prev.filter((x) => x !== t.name) : [...prev, t.name],
                        )
                      }
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition ${
                        active
                          ? 'blue-gradient-bg text-white border-transparent'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {t.name} ({t._count?.contacts ?? 0})
                    </button>
                  );
                })}
              </div>
            )}

            {audienceMode === 'SELECTED' && (
              <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                {contacts.map((c) => {
                  const checked = selectedContactIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className="flex items-center justify-between px-4 py-2.5 text-sm cursor-pointer hover:bg-blue-50/40"
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedContactIds((prev) =>
                              checked ? prev.filter((id) => id !== c.id) : [...prev, c.id],
                            )
                          }
                          className="accent-[#2563EB]"
                        />
                        <span className="font-medium">{c.fullName}</span>
                        <span className="font-mono text-xs text-slate-400">{c.phoneE164}</span>
                      </div>
                      <span className="text-xs font-semibold text-slate-500">{c.optInStatus}</span>
                    </label>
                  );
                })}
              </div>
            )}

            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={excludeUnsubscribed}
                onChange={(e) => setExcludeUnsubscribed(e.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
              Exclude unsubscribed / non-opted-in contacts (Recommended for compliance)
            </label>

            <div className="rounded-xl bg-blue-50/70 dark:bg-slate-800 px-4 py-3 text-xs font-semibold text-[#102A56] dark:text-slate-200 flex items-center gap-2">
              <Users className="h-4 w-4 text-[#2563EB]" />
              Estimated Eligible Recipients: {estimatedRecipientCount}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-[#102A56] dark:text-white">
              Step 3: Select WhatsApp Message Template
            </h2>

            {templates.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                No templates found. Go to <button type="button" onClick={() => navigate('/templates')} className="underline font-bold">Templates</button> to sync approved templates from Meta or save a draft.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">Template</label>
                    <select
                      value={templateId}
                      onChange={(e) => setTemplateId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                    >
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.category} • {t.language} • {t.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedTemplate && selectedTemplate.headerType !== 'NONE' && selectedTemplate.headerType !== 'TEXT' && (
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">
                        Header {selectedTemplate.headerType} Media URL
                      </label>
                      <input
                        type="url"
                        value={headerMediaUrl}
                        onChange={(e) => setHeaderMediaUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                  )}

                  {variables.map((val, idx) => (
                    <div key={idx}>
                      <label className="block text-xs font-semibold mb-1">
                        Template Variable &#123;&#123;{idx + 1}&#125;&#125;
                      </label>
                      <input
                        value={val}
                        onChange={(e) =>
                          setVariables((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                        }
                        placeholder={`Value for {{${idx + 1}}}`}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                  ))}
                </div>

                {selectedTemplate && (
                  <div className="rounded-2xl bg-[#E5DDD5] dark:bg-slate-800 p-4">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                      Live Template Preview ({selectedTemplate.status})
                    </p>
                    <div className="rounded-2xl bg-white dark:bg-slate-900 p-4 shadow-sm text-sm whitespace-pre-wrap">
                      {variables.reduce(
                        (text, v, i) => text.replaceAll(`{{${i + 1}}}`, v || `{{${i + 1}}}`),
                        selectedTemplate.bodyText,
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#102A56] dark:text-white flex items-center gap-2">
              <Calculator className="h-5 w-5 text-[#2563EB]" />
              Step 4: Campaign Cost Estimation
            </h2>
            {estimate && (
              <div className="space-y-4">
                {!estimate.rateCardMetadata.isConfigured && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    Meta India unit price for <strong>{category}</strong> is currently 0.00. Configure your verified Meta rate card under Pricing Settings for accurate estimates.
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <CostRow label="Recipients" value={String(estimate.recipientsCount)} />
                  <CostRow
                    label="Estimated Meta Charges"
                    value={`${estimate.currency} ${estimate.metaEstimatedCost.toFixed(2)}`}
                  />
                  <CostRow
                    label="Provider Charges"
                    value={`${estimate.currency} ${estimate.providerEstimatedCost.toFixed(2)}`}
                  />
                  <CostRow
                    label="Neuralix Platform Fee"
                    value={`${estimate.currency} ${estimate.platformEstimatedFee.toFixed(2)}`}
                  />
                  <CostRow
                    label={`GST (${estimate.gstPercentage}%)`}
                    value={`${estimate.currency} ${estimate.gstAmount.toFixed(2)}`}
                  />
                  <CostRow
                    label="Total Estimated Cost"
                    value={`${estimate.currency} ${estimate.totalEstimatedCost.toFixed(2)}`}
                    highlight
                  />
                </div>
                <p className="text-xs text-slate-500">{estimate.disclaimer}</p>
              </div>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-[#102A56] dark:text-white">
              Step 5: Review & Confirm Campaign
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-blue-100 p-4 space-y-2 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-400">CAMPAIGN SUMMARY</p>
                <p className="text-sm font-bold">{name || 'Untitled'}</p>
                <p className="text-xs text-slate-500">
                  Category: {category} • Eligible Recipients: {estimatedRecipientCount}
                </p>
                <p className="text-xs text-slate-500">
                  Estimated Total: {estimate?.currency || 'INR'}{' '}
                  {estimate?.totalEstimatedCost.toFixed(2) || '0.00'}
                </p>
              </div>

              <div className="rounded-xl border border-blue-100 p-4 space-y-2 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-400">PRE-FLIGHT COMPLIANCE CHECKS</p>
                <div className="flex items-center gap-2 text-xs">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>Opt-in enforcement: {excludeUnsubscribed ? 'Strict OPTED_IN only' : 'Warning: Unsubscribed included'}</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {selectedTemplate?.status === 'APPROVED' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                  )}
                  <span>Template status: {selectedTemplate?.status || 'None'}</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {whatsappStatus?.status === 'CONNECTED' && !whatsappStatus.sandboxMode ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                  )}
                  <span>
                    WhatsApp Cloud API: {whatsappStatus?.status || 'NOT CONFIGURED'} (Tier:{' '}
                    {whatsappStatus?.messagingLimitTier || 'Standard'})
                  </span>
                </div>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="h-4 w-4 mt-0.5 accent-[#2563EB]"
              />
              I confirm the audience has appropriate WhatsApp consent, the template content is verified, and I authorize queueing this campaign.
            </label>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="flex items-center justify-between pt-4 border-t border-blue-100 dark:border-slate-800">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-40 dark:border-slate-700"
          >
            <ChevronLeft className="h-4 w-4" /> Back
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 0 && !name.trim()) {
                  pushToast('warning', 'Campaign Name Required');
                  return;
                }
                if (step === 2 && !templateId) {
                  pushToast('warning', 'Template Required', 'Select or create a template first.');
                  return;
                }
                setStep((s) => s + 1);
              }}
              className="inline-flex items-center gap-1 rounded-xl blue-gradient-bg px-5 py-2 text-xs font-semibold text-white shadow-glow"
            >
              Next Step <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={submitting || !confirmed}
                onClick={() => handleCreate(false)}
                className="rounded-xl border border-blue-200 px-4 py-2 text-xs font-semibold text-[#2563EB] disabled:opacity-50"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={submitting || !confirmed}
                onClick={() => handleCreate(true)}
                className="inline-flex items-center gap-1.5 rounded-xl blue-gradient-bg px-5 py-2 text-xs font-semibold text-white shadow-glow disabled:opacity-50"
              >
                <Rocket className="h-4 w-4" />
                {submitting ? 'Processing...' : scheduledAt ? 'Schedule Campaign' : 'Launch Campaign'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CostRow({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl p-4 ${
        highlight
          ? 'blue-gradient-bg text-white shadow-glow'
          : 'bg-blue-50/70 dark:bg-slate-800 text-[#102A56] dark:text-white'
      }`}
    >
      <p className={`text-xs ${highlight ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
        {label}
      </p>
      <p className="text-lg font-bold mt-1">{value}</p>
    </div>
  );
}

