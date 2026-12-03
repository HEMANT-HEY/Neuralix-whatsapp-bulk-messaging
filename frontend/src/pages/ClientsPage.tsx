import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Plus,
  MessageSquareCode,
  ArrowRightLeft,
  UserPlus,
  CheckCircle2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface ClientRow {
  id: string;
  name: string;
  legalName: string | null;
  gstin: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  walletBalance: number;
  currency: string;
  whatsappAccount: {
    wabaId: string;
    phoneNumberId: string;
    displayPhoneNumber: string | null;
    verifiedName: string | null;
    status: string;
  } | null;
  counts: {
    contacts: number;
    campaigns: number;
    messageTemplates: number;
    admins: number;
  };
}

export function ClientsPage() {
  const navigate = useNavigate();
  const { admin, switchClient, refreshMe } = useAuth();
  const { pushToast } = useToast();

  const [clients, setClients] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [userModalClient, setUserModalClient] = useState<ClientRow | null>(null);

  const [form, setForm] = useState({
    name: '',
    legalName: '',
    gstin: '',
    phone: '',
    email: '',
    city: '',
    fixedCampaignFee: '149',
  });

  const [userForm, setUserForm] = useState({
    fullName: '',
    mobile: '',
    email: '',
    password: '',
    role: 'ADMIN' as 'ADMIN' | 'MANAGER' | 'OPERATOR',
  });

  const loadClients = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ clients: ClientRow[] }>('/clients');
      setClients(res.clients);
    } catch (err) {
      pushToast('error', 'Failed to load clients', (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, []);

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ client: { id: string; name: string } }>('/clients', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          fixedCampaignFee: Number(form.fixedCampaignFee || 149),
        }),
      });
      pushToast('success', 'Client Workspace Created', `${res.client.name} is ready for WABA setup.`);
      setAddOpen(false);
      setForm({
        name: '',
        legalName: '',
        gstin: '',
        phone: '',
        email: '',
        city: '',
        fixedCampaignFee: '149',
      });
      await Promise.all([loadClients(), refreshMe()]);
    } catch (err) {
      pushToast('error', 'Creation Failed', (err as Error).message);
    }
  };

  const handleSwitch = async (client: ClientRow, redirectPath?: string) => {
    try {
      await switchClient(client.id);
      pushToast('success', 'Workspace Switched', `Now operating as ${client.name}`);
      if (redirectPath) {
        navigate(redirectPath);
      } else {
        navigate('/');
      }
    } catch (err) {
      pushToast('error', 'Switch Failed', (err as Error).message);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userModalClient) return;
    try {
      await apiFetch(`/clients/${userModalClient.id}/users`, {
        method: 'POST',
        body: JSON.stringify(userForm),
      });
      pushToast(
        'success',
        'Client Login Created',
        `User ${userForm.mobile} locked to ${userModalClient.name}.`,
      );
      setUserModalClient(null);
      setUserForm({ fullName: '', mobile: '', email: '', password: '', role: 'ADMIN' });
      loadClients();
    } catch (err) {
      pushToast('error', 'User Creation Failed', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">
            Client Workspaces & Per-Client WhatsApp Numbers
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Isolate each client’s own Meta WABA, Phone Number ID, Contacts, Templates, Wallet, and Campaigns.
          </p>
        </div>

        <button
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl blue-gradient-bg px-4 py-2.5 text-xs font-semibold text-white shadow-glow"
        >
          <Plus className="h-4 w-4" /> Add New Client
        </button>
      </div>

      {loading ? (
        <div className="glass-card rounded-2xl p-8 text-sm text-slate-500">Loading client workspaces...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {clients.map((c) => {
            const isCurrent = admin?.businessId === c.id;
            const wa = c.whatsappAccount;
            return (
              <div
                key={c.id}
                className={`glass-card rounded-2xl p-5 space-y-4 border-2 transition ${
                  isCurrent ? 'border-[#2563EB] shadow-glow' : 'border-transparent'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0 dark:bg-blue-950/60 dark:text-sky-400">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-[#102A56] dark:text-white truncate">{c.name}</h3>
                      <p className="text-xs text-slate-400 truncate">
                        {c.city || 'India'} {c.gstin ? `• GSTIN: ${c.gstin}` : ''}
                      </p>
                    </div>
                  </div>
                  {isCurrent && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB] shrink-0">
                      <CheckCircle2 className="h-3 w-3" /> Active
                    </span>
                  )}
                </div>

                {/* WhatsApp Status */}
                <div className="rounded-xl bg-blue-50/60 dark:bg-slate-800/70 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">WhatsApp Number</span>
                    <span
                      className={`font-semibold ${
                        wa?.status === 'CONNECTED' ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {wa?.status || 'NOT CONFIGURED'}
                    </span>
                  </div>
                  <p className="font-mono text-[#102A56] dark:text-white font-semibold">
                    {wa?.displayPhoneNumber || 'No dedicated number linked yet'}
                  </p>
                  {wa?.wabaId && <p className="text-[11px] text-slate-400">WABA: {wa.wabaId}</p>}
                </div>

                {/* Stats */}
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-white/70 dark:bg-slate-900/60 py-2 border border-blue-100/70 dark:border-slate-800">
                    <p className="text-slate-400 text-[11px]">Contacts</p>
                    <p className="font-bold">{c.counts.contacts}</p>
                  </div>
                  <div className="rounded-xl bg-white/70 dark:bg-slate-900/60 py-2 border border-blue-100/70 dark:border-slate-800">
                    <p className="text-slate-400 text-[11px]">Campaigns</p>
                    <p className="font-bold">{c.counts.campaigns}</p>
                  </div>
                  <div className="rounded-xl bg-white/70 dark:bg-slate-900/60 py-2 border border-blue-100/70 dark:border-slate-800">
                    <p className="text-slate-400 text-[11px]">Wallet</p>
                    <p className="font-bold">₹{c.walletBalance.toFixed(0)}</p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    onClick={() => handleSwitch(c)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl blue-gradient-bg px-3 py-2 text-xs font-semibold text-white"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    {isCurrent ? 'Open Dashboard' : 'Switch Workspace'}
                  </button>
                  <button
                    onClick={() => handleSwitch(c, '/whatsapp')}
                    title="Configure this client's WhatsApp Business API"
                    className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-[#2563EB] hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <MessageSquareCode className="h-3.5 w-3.5" /> WABA
                  </button>
                  <button
                    onClick={() => setUserModalClient(c)}
                    title="Create dedicated client portal login"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Client Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleCreateClient}
            className="glass-card rounded-2xl p-6 max-w-lg w-full space-y-4 bg-white dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#102A56] dark:text-white">
                Add New Client Workspace
              </h2>
              <button type="button" onClick={() => setAddOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Client Brand Name *</label>
                <input
                  required
                  placeholder="e.g. Sharma Jewellers"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Legal Entity Name</label>
                <input
                  value={form.legalName}
                  onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">GSTIN (Optional)</label>
                <input
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value })}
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
              <div>
                <label className="block text-xs font-semibold mb-1">Phone</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Platform Fee (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={form.fixedCampaignFee}
                  onChange={(e) => setForm({ ...form, fixedCampaignFee: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl blue-gradient-bg px-5 py-2 text-xs font-semibold text-white shadow-glow"
              >
                Create Client Workspace
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Optional Client Portal User Modal */}
      {userModalClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleCreateUser}
            className="glass-card rounded-2xl p-6 max-w-md w-full space-y-4 bg-white dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#102A56] dark:text-white">
                  Create Client Portal Login
                </h2>
                <p className="text-xs text-slate-500">Locked strictly to {userModalClient.name}</p>
              </div>
              <button type="button" onClick={() => setUserModalClient(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input
                  required
                  value={userForm.fullName}
                  onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Mobile / Login Username</label>
                <input
                  required
                  value={userForm.mobile}
                  onChange={(e) => setUserForm({ ...userForm, mobile: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Initial Password (min 8 chars, 1 uppercase, 1 number)
                </label>
                <input
                  type="password"
                  required
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Role</label>
                <select
                  value={userForm.role}
                  onChange={(e) =>
                    setUserForm({ ...userForm, role: e.target.value as 'ADMIN' | 'MANAGER' | 'OPERATOR' })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="ADMIN">Client Admin</option>
                  <option value="MANAGER">Manager</option>
                  <option value="OPERATOR">Operator</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUserModalClient(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl blue-gradient-bg px-5 py-2 text-xs font-semibold text-white"
              >
                Create User
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
