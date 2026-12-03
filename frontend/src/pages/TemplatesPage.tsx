import React, { useEffect, useState } from 'react';
import { RefreshCw, FileText, Plus, Trash2, CheckCircle2, Clock } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/EmptyState';

export interface MessageTemplate {
  id: string;
  name: string;
  category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION' | 'SERVICE';
  language: string;
  status: 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED' | 'DISABLED';
  headerType: string;
  headerText: string | null;
  bodyText: string;
  footerText: string | null;
  variableCount: number;
  lastSyncedAt: string | null;
}

export function TemplatesPage() {
  const { pushToast } = useToast();
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [selected, setSelected] = useState<MessageTemplate | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const [form, setForm] = useState({
    name: '',
    category: 'MARKETING' as MessageTemplate['category'],
    language: 'en',
    headerType: 'NONE',
    headerText: '',
    bodyText: 'Hello {{1}}, thank you for choosing Neuralix.ai! Your offer code is {{2}}.',
    footerText: 'Reply STOP to opt out',
  });

  const loadTemplates = async () => {
    try {
      const res = await apiFetch<{ templates: MessageTemplate[] }>('/templates');
      setTemplates(res.templates);
      if (!selected && res.templates.length > 0) setSelected(res.templates[0]);
    } catch (err) {
      pushToast('error', 'Failed to load templates', (err as Error).message);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  const handleSyncMeta = async () => {
    setSyncing(true);
    try {
      const res = await apiFetch<{ syncedCount: number; templates: MessageTemplate[] }>(
        '/templates/sync',
        { method: 'POST' },
      );
      setTemplates(res.templates);
      if (res.templates.length > 0) setSelected(res.templates[0]);
      pushToast('success', 'Templates Synced', `Synced ${res.syncedCount} template(s) from Meta.`);
    } catch (err) {
      pushToast('error', 'Meta Sync Unavailable', (err as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ template: MessageTemplate }>('/templates', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      pushToast(
        'info',
        'Draft Template Saved',
        'Marked as PENDING. Submit and approve in Meta WhatsApp Manager, then sync from Meta before live dispatch.',
      );
      setShowCreate(false);
      await loadTemplates();
      setSelected(res.template);
    } catch (err) {
      pushToast('error', 'Create Failed', (err as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/templates/${id}`, { method: 'DELETE' });
      pushToast('success', 'Template Deleted');
      if (selected?.id === id) setSelected(null);
      loadTemplates();
    } catch (err) {
      pushToast('error', 'Delete Failed', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">
            WhatsApp Message Templates
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Sync Meta-approved templates for campaign dispatch or preview variable placeholders.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-[#102A56] hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <Plus className="h-4 w-4" />
            Save Draft Template
          </button>
          <button
            onClick={handleSyncMeta}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-xl blue-gradient-bg px-4 py-2 text-xs font-semibold text-white shadow-glow disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync from Meta'}
          </button>
        </div>
      </div>

      {showCreate && (
        <form onSubmit={handleCreateDraft} className="glass-card rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#102A56] dark:text-white">
            Register Draft Template (Preview Only until Meta Approved)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Template Name (lowercase_underscore)</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="festival_offer_2026"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as MessageTemplate['category'] })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="MARKETING">MARKETING</option>
                <option value="UTILITY">UTILITY</option>
                <option value="AUTHENTICATION">AUTHENTICATION</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Language Code</label>
              <input
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Body Text (supports &#123;&#123;1&#125;&#125;, &#123;&#123;2&#125;&#125;)</label>
            <textarea
              rows={3}
              required
              value={form.bodyText}
              onChange={(e) => setForm({ ...form, bodyText: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl blue-gradient-bg px-5 py-2 text-xs font-semibold text-white"
            >
              Save Draft
            </button>
          </div>
        </form>
      )}

      {templates.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No WhatsApp templates synced"
          description="Connect your Meta WhatsApp Business Account and click 'Sync from Meta' to fetch approved templates, or save a local draft template for campaign previewing."
          actionLabel="Sync Templates from Meta"
          onAction={handleSyncMeta}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                onClick={() => setSelected(tpl)}
                className={`glass-card rounded-2xl p-5 cursor-pointer transition border-2 ${
                  selected?.id === tpl.id
                    ? 'border-[#2563EB] shadow-glow'
                    : 'border-transparent hover:border-blue-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-sm font-bold text-[#102A56] dark:text-white">
                      {tpl.name}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {tpl.category} • {tpl.language} • {tpl.variableCount} variable(s)
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      tpl.status === 'APPROVED'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {tpl.status === 'APPROVED' ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <Clock className="h-3 w-3" />
                    )}
                    {tpl.status}
                  </span>
                </div>
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
                  {tpl.bodyText}
                </p>
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(tpl.id);
                    }}
                    className="text-xs text-slate-400 hover:text-red-600 inline-flex items-center gap-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* WhatsApp Preview */}
          <div className="glass-card rounded-2xl p-6">
            <h3 className="text-sm font-bold text-[#102A56] dark:text-white mb-4">
              WhatsApp Message Preview
            </h3>
            {selected ? (
              <div className="rounded-2xl bg-[#E5DDD5] dark:bg-slate-800 p-4">
                <div className="rounded-2xl rounded-tl-none bg-white dark:bg-slate-900 p-4 shadow-sm space-y-2">
                  {selected.headerType !== 'NONE' && (
                    <div className="rounded-xl bg-blue-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-[#2563EB]">
                      [{selected.headerType} HEADER] {selected.headerText || ''}
                    </div>
                  )}
                  <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                    {selected.bodyText}
                  </p>
                  {selected.footerText && (
                    <p className="text-[11px] text-slate-400 pt-1">{selected.footerText}</p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Select a template to preview.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

