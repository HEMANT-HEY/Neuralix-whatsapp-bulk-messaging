import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  UserPlus,
  UploadCloud,
  Download,
  Trash2,
  Edit3,
  Users,
  X,
  History,
} from 'lucide-react';
import { apiFetch, downloadFile } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/EmptyState';
import { TableSkeleton } from '../components/Skeleton';

interface ContactTag {
  id: string;
  name: string;
  _count?: { contacts: number };
}

interface ContactItem {
  id: string;
  fullName: string;
  phoneE164: string;
  countryCode: string;
  email: string | null;
  city: string | null;
  optInStatus: 'OPTED_IN' | 'OPTED_OUT' | 'PENDING';
  optInSource: string | null;
  optInTimestamp: string | null;
  createdAt: string;
  tags: ContactTag[];
}

interface ImportHistoryItem {
  id: string;
  fileName: string;
  totalRows: number;
  importedCount: number;
  duplicateCount: number;
  invalidCount: number;
  rejectedCount: number;
  createdAt: string;
}

export function ContactsPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [tags, setTags] = useState<ContactTag[]>([]);
  const [imports, setImports] = useState<ImportHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'list' | 'history'>('list');

  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [optInFilter, setOptInFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ContactItem | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    city: '',
    tagsText: '',
    optInStatus: 'OPTED_IN' as 'OPTED_IN' | 'OPTED_OUT' | 'PENDING',
    optInSource: 'Manual Admin Entry',
  });

  const loadContacts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (selectedTag) params.set('tag', selectedTag);
      if (optInFilter) params.set('optInStatus', optInFilter);

      const [cRes, tRes, iRes] = await Promise.all([
        apiFetch<{ total: number; items: ContactItem[] }>(`/contacts?${params.toString()}`),
        apiFetch<{ tags: ContactTag[] }>('/contacts/tags'),
        apiFetch<{ imports: ImportHistoryItem[] }>('/contacts/imports'),
      ]);
      setContacts(cRes.items);
      setTotal(cRes.total);
      setTags(tRes.tags);
      setImports(iRes.imports);
    } catch (err) {
      pushToast('error', 'Failed to load contacts', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [search, selectedTag, optInFilter, pushToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadContacts();
    }, 200);
    return () => clearTimeout(t);
  }, [loadContacts]);

  const openAddModal = () => {
    setEditing(null);
    setForm({
      fullName: '',
      phone: '',
      email: '',
      city: '',
      tagsText: '',
      optInStatus: 'OPTED_IN',
      optInSource: 'Manual Admin Entry',
    });
    setModalOpen(true);
  };

  const openEditModal = (c: ContactItem) => {
    setEditing(c);
    setForm({
      fullName: c.fullName,
      phone: c.phoneE164,
      email: c.email || '',
      city: c.city || '',
      tagsText: c.tags.map((t) => t.name).join(', '),
      optInStatus: c.optInStatus,
      optInSource: c.optInSource || 'Admin Edit',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const tagsArr = form.tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (editing) {
        await apiFetch(`/contacts/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: form.fullName,
            phone: form.phone,
            email: form.email,
            city: form.city,
            tags: tagsArr,
            optInStatus: form.optInStatus,
            optInSource: form.optInSource,
          }),
        });
        pushToast('success', 'Contact Updated', 'Changes saved with consent audit record.');
      } else {
        await apiFetch('/contacts', {
          method: 'POST',
          body: JSON.stringify({
            fullName: form.fullName,
            phone: form.phone,
            email: form.email,
            city: form.city,
            tags: tagsArr,
            optInStatus: form.optInStatus,
            optInSource: form.optInSource,
          }),
        });
        pushToast('success', 'Contact Added', 'Phone normalized to international E.164 format.');
      }
      setModalOpen(false);
      loadContacts();
    } catch (err) {
      pushToast('error', 'Save Failed', (err as Error).message);
    }
  };

  const handleDelete = async (c: ContactItem) => {
    try {
      await apiFetch(`/contacts/${c.id}`, { method: 'DELETE' });
      pushToast('success', 'Contact Deleted', c.fullName);
      loadContacts();
    } catch (err) {
      pushToast('error', 'Delete Failed', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">Contact Directory</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage customer phone numbers, E.164 normalization, tags, and verified WhatsApp opt-in consent ({total} total).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() =>
              downloadFile('/contacts/sample-template', 'neuralix-contacts-template.csv')
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#102A56] hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            Sample CSV
          </button>
          <button
            onClick={() => navigate('/contacts/import')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#2563EB] hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            Bulk Import
          </button>
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-xl blue-gradient-bg px-4 py-2 text-xs font-semibold text-white shadow-glow"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add Contact
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setTab('list')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === 'list'
              ? 'blue-gradient-bg text-white'
              : 'bg-white text-slate-600 border border-blue-100 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800'
          }`}
        >
          <Users className="h-3.5 w-3.5" /> Contacts ({total})
        </button>
        <button
          onClick={() => setTab('history')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === 'history'
              ? 'blue-gradient-bg text-white'
              : 'bg-white text-slate-600 border border-blue-100 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800'
          }`}
        >
          <History className="h-3.5 w-3.5" /> Import History ({imports.length})
        </button>
      </div>

      {tab === 'list' ? (
        <>
          <div className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by customer name, E.164 phone, email, or city..."
                className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 py-2 text-sm outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <select
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All Tags</option>
              {tags.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name} ({t._count?.contacts ?? 0})
                </option>
              ))}
            </select>

            <select
              value={optInFilter}
              onChange={(e) => setOptInFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All Consent Statuses</option>
              <option value="OPTED_IN">Opted In</option>
              <option value="PENDING">Pending Consent</option>
              <option value="OPTED_OUT">Opted Out</option>
            </select>
          </div>

          {loading ? (
            <TableSkeleton />
          ) : contacts.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No contacts found"
              description="Add an individual customer or bulk import a CSV/Excel contact list with opt-in consent."
              actionLabel="Import CSV / Excel"
              onAction={() => navigate('/contacts/import')}
            />
          ) : (
            <div className="glass-card rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-blue-50/70 text-xs font-semibold uppercase text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3.5">Customer</th>
                      <th className="px-4 py-3.5">Phone (E.164)</th>
                      <th className="px-4 py-3.5">City</th>
                      <th className="px-4 py-3.5">Tags</th>
                      <th className="px-4 py-3.5">Opt-In Status</th>
                      <th className="px-4 py-3.5">Source</th>
                      <th className="px-4 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-100/60 dark:divide-slate-800">
                    {contacts.map((c) => (
                      <tr key={c.id} className="hover:bg-blue-50/30 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#102A56] dark:text-white">{c.fullName}</p>
                          <p className="text-xs text-slate-400">{c.email || '—'}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{c.phoneE164}</td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {c.city || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {c.tags.length === 0 ? (
                              <span className="text-xs text-slate-400">—</span>
                            ) : (
                              c.tags.map((t) => (
                                <span
                                  key={t.id}
                                  className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-[#2563EB] dark:bg-blue-950/60 dark:text-sky-400"
                                >
                                  {t.name}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              c.optInStatus === 'OPTED_IN'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : c.optInStatus === 'OPTED_OUT'
                                  ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            {c.optInStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {c.optInSource || '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => openEditModal(c)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-blue-50 hover:text-[#2563EB] dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(c)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-slate-800"
                            >
                              <Trash2 className="h-4 w-4" />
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
        </>
      ) : (
        <div className="glass-card rounded-2xl overflow-hidden">
          {imports.length === 0 ? (
            <EmptyState
              icon={History}
              title="No import history yet"
              description="Bulk CSV and Excel contact imports are tracked here with success, duplicate, and rejection counts."
              actionLabel="Import Contacts"
              onAction={() => navigate('/contacts/import')}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-blue-50/70 text-xs font-semibold uppercase text-slate-500 dark:bg-slate-800/70">
                  <tr>
                    <th className="px-4 py-3">File Name</th>
                    <th className="px-4 py-3">Total Rows</th>
                    <th className="px-4 py-3">Imported</th>
                    <th className="px-4 py-3">Duplicates</th>
                    <th className="px-4 py-3">Invalid</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-100/60 dark:divide-slate-800">
                  {imports.map((imp) => (
                    <tr key={imp.id}>
                      <td className="px-4 py-3 font-medium">{imp.fileName}</td>
                      <td className="px-4 py-3">{imp.totalRows}</td>
                      <td className="px-4 py-3 text-emerald-600 font-semibold">{imp.importedCount}</td>
                      <td className="px-4 py-3 text-amber-600">{imp.duplicateCount}</td>
                      <td className="px-4 py-3 text-red-600">{imp.invalidCount}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {new Date(imp.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Contact Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSave}
            className="glass-card rounded-2xl p-6 max-w-lg w-full space-y-4 bg-white dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#102A56] dark:text-white">
                {editing ? 'Edit Contact' : 'Add New Contact'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Customer Name</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone (e.g. +919876543210)</label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">City</label>
                <input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Tags (comma-separated)</label>
              <input
                value={form.tagsText}
                onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                placeholder="VIP, Retail, Mumbai"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">WhatsApp Opt-In Status</label>
                <select
                  value={form.optInStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      optInStatus: e.target.value as 'OPTED_IN' | 'OPTED_OUT' | 'PENDING',
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="OPTED_IN">OPTED_IN (Verified Consent)</option>
                  <option value="PENDING">PENDING</option>
                  <option value="OPTED_OUT">OPTED_OUT</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Opt-In Source</label>
                <input
                  value={form.optInSource}
                  onChange={(e) => setForm({ ...form, optInSource: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl blue-gradient-bg px-5 py-2 text-xs font-semibold text-white shadow-glow"
              >
                {editing ? 'Update Contact' : 'Save Contact'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

