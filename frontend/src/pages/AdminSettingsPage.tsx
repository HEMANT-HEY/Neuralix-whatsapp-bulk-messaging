import React, { useEffect, useState } from 'react';
import { Settings, Shield, Building2, KeyRound, Save } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function AdminSettingsPage() {
  const { changePassword, refreshMe } = useAuth();
  const { pushToast } = useToast();

  const [tab, setTab] = useState<'system' | 'business' | 'profile' | 'legal' | 'audit'>('system');

  const [sys, setSys] = useState({
    gstPercentage: 18,
    platformMarkupPercentage: 0,
    fixedCampaignFee: 149,
    minimumWalletBalance: 500,
    defaultCurrency: 'INR',
    campaignConcurrency: 5,
    messagesPerSecond: 20,
    retryAttempts: 3,
    maskPhoneNumbers: true,
    dataRetentionDays: 365,
    notificationEmail: '',
    fcmEnabled: false,
    privacyPolicyText: '',
    termsText: '',
  });

  const [biz, setBiz] = useState({
    name: '',
    legalName: '',
    gstin: '',
    address: '',
    city: '',
    state: '',
    country: 'India',
    phone: '',
    email: '',
    website: '',
  });

  const [profile, setProfile] = useState({ fullName: '', email: '', fcmToken: '' });
  const [passwords, setPasswords] = useState({ current: '', next: '' });
  const [auditLogs, setAuditLogs] = useState<
    Array<{ id: string; action: string; entityType: string; createdAt: string; ipAddress: string | null }>
  >([]);

  useEffect(() => {
    Promise.all([
      apiFetch<{ settings: typeof sys | null; business: typeof biz | null; admin: typeof profile | null }>(
        '/settings/system',
      ),
      apiFetch<{ logs: typeof auditLogs }>('/settings/audit-logs'),
    ])
      .then(([sRes, aRes]) => {
        if (sRes.settings) setSys(sRes.settings);
        if (sRes.business) {
          setBiz({
            name: sRes.business.name || '',
            legalName: sRes.business.legalName || '',
            gstin: sRes.business.gstin || '',
            address: sRes.business.address || '',
            city: sRes.business.city || '',
            state: sRes.business.state || '',
            country: sRes.business.country || 'India',
            phone: sRes.business.phone || '',
            email: sRes.business.email || '',
            website: sRes.business.website || '',
          });
        }
        if (sRes.admin) {
          setProfile({
            fullName: sRes.admin.fullName || '',
            email: sRes.admin.email || '',
            fcmToken: '',
          });
        }
        setAuditLogs(aRes.logs);
      })
      .catch(() => {});
  }, []);

  const saveSystem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/settings/system', { method: 'PUT', body: JSON.stringify(sys) });
      pushToast('success', 'System Settings Saved');
    } catch (err) {
      pushToast('error', 'Save Failed', (err as Error).message);
    }
  };

  const saveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/settings/business', { method: 'PUT', body: JSON.stringify(biz) });
      await refreshMe();
      pushToast('success', 'Company Details Updated');
    } catch (err) {
      pushToast('error', 'Save Failed', (err as Error).message);
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/settings/profile', { method: 'PUT', body: JSON.stringify(profile) });
      await refreshMe();
      pushToast('success', 'Admin Profile Updated');
    } catch (err) {
      pushToast('error', 'Save Failed', (err as Error).message);
    }
  };

  const updatePw = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await changePassword(passwords.current, passwords.next);
      setPasswords({ current: '', next: '' });
      pushToast('success', 'Password Changed');
    } catch (err) {
      pushToast('error', 'Password Change Failed', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">
          Admin & Platform Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage admin profile, password security, BullMQ campaign defaults, company GST details, and compliance policies.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'system', label: 'Campaign & API Defaults', icon: Settings },
          { key: 'business', label: 'Company Information', icon: Building2 },
          { key: 'profile', label: 'Admin Profile & Password', icon: KeyRound },
          { key: 'legal', label: 'Privacy & Terms', icon: Shield },
          { key: 'audit', label: 'Audit Logs', icon: Shield },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === t.key
                  ? 'blue-gradient-bg text-white shadow-glow'
                  : 'bg-white text-slate-600 border border-blue-100 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'system' && (
        <form onSubmit={saveSystem} className="glass-card rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <NumInput
              label="GST Percentage (%)"
              value={sys.gstPercentage}
              onChange={(v) => setSys({ ...sys, gstPercentage: v })}
            />
            <NumInput
              label="Platform Markup (%)"
              value={sys.platformMarkupPercentage}
              onChange={(v) => setSys({ ...sys, platformMarkupPercentage: v })}
            />
            <NumInput
              label="Fixed Campaign Fee (INR)"
              value={sys.fixedCampaignFee}
              onChange={(v) => setSys({ ...sys, fixedCampaignFee: v })}
            />
            <NumInput
              label="Minimum Wallet Balance"
              value={sys.minimumWalletBalance}
              onChange={(v) => setSys({ ...sys, minimumWalletBalance: v })}
            />
            <NumInput
              label="BullMQ Worker Concurrency"
              value={sys.campaignConcurrency}
              onChange={(v) => setSys({ ...sys, campaignConcurrency: v })}
            />
            <NumInput
              label="Rate Limit (Messages / Sec)"
              value={sys.messagesPerSecond}
              onChange={(v) => setSys({ ...sys, messagesPerSecond: v })}
            />
            <NumInput
              label="Retry Attempts"
              value={sys.retryAttempts}
              onChange={(v) => setSys({ ...sys, retryAttempts: v })}
            />
            <NumInput
              label="Data Retention (Days)"
              value={sys.dataRetentionDays}
              onChange={(v) => setSys({ ...sys, dataRetentionDays: v })}
            />
            <div>
              <label className="block text-xs font-semibold mb-1">Notification Email</label>
              <input
                type="email"
                value={sys.notificationEmail || ''}
                onChange={(e) => setSys({ ...sys, notificationEmail: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={sys.maskPhoneNumbers}
                onChange={(e) => setSys({ ...sys, maskPhoneNumbers: e.target.checked })}
                className="accent-[#2563EB]"
              />
              Mask phone numbers in live message tracking reports
            </label>
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={sys.fcmEnabled}
                onChange={(e) => setSys({ ...sys, fcmEnabled: e.target.checked })}
                className="accent-[#2563EB]"
              />
              Enable Firebase Cloud Messaging (FCM) admin notifications
            </label>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl blue-gradient-bg px-5 py-2.5 text-xs font-semibold text-white shadow-glow"
          >
            <Save className="h-4 w-4" /> Save Defaults
          </button>
        </form>
      )}

      {tab === 'business' && (
        <form onSubmit={saveBusiness} className="glass-card rounded-2xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TxtInput label="Brand / Workspace Name" value={biz.name} onChange={(v) => setBiz({ ...biz, name: v })} />
            <TxtInput label="Legal Entity Name" value={biz.legalName} onChange={(v) => setBiz({ ...biz, legalName: v })} />
            <TxtInput label="GSTIN" value={biz.gstin} onChange={(v) => setBiz({ ...biz, gstin: v })} />
            <TxtInput label="Support Phone" value={biz.phone} onChange={(v) => setBiz({ ...biz, phone: v })} />
            <TxtInput label="Business Email" value={biz.email} onChange={(v) => setBiz({ ...biz, email: v })} />
            <TxtInput label="Website" value={biz.website} onChange={(v) => setBiz({ ...biz, website: v })} />
            <TxtInput label="City" value={biz.city} onChange={(v) => setBiz({ ...biz, city: v })} />
            <TxtInput label="State" value={biz.state} onChange={(v) => setBiz({ ...biz, state: v })} />
          </div>
          <TxtInput label="Address" value={biz.address} onChange={(v) => setBiz({ ...biz, address: v })} />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl blue-gradient-bg px-5 py-2.5 text-xs font-semibold text-white"
          >
            <Save className="h-4 w-4" /> Update Company Info
          </button>
        </form>
      )}

      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={saveProfile} className="glass-card rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#102A56] dark:text-white">Admin Profile</h2>
            <TxtInput label="Full Name" value={profile.fullName} onChange={(v) => setProfile({ ...profile, fullName: v })} />
            <TxtInput label="Recovery Email" value={profile.email} onChange={(v) => setProfile({ ...profile, email: v })} />
            <button
              type="submit"
              className="rounded-xl blue-gradient-bg px-5 py-2.5 text-xs font-semibold text-white"
            >
              Save Profile
            </button>
          </form>

          <form onSubmit={updatePw} className="glass-card rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#102A56] dark:text-white">Change Password</h2>
            <div>
              <label className="block text-xs font-semibold mb-1">Current Password</label>
              <input
                type="password"
                required
                value={passwords.current}
                onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">New Password</label>
              <input
                type="password"
                required
                value={passwords.next}
                onChange={(e) => setPasswords({ ...passwords, next: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl blue-gradient-bg px-5 py-2.5 text-xs font-semibold text-white"
            >
              Update Password
            </button>
          </form>
        </div>
      )}

      {tab === 'legal' && (
        <form onSubmit={saveSystem} className="glass-card rounded-2xl p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Privacy Policy</label>
            <textarea
              rows={5}
              value={sys.privacyPolicyText}
              onChange={(e) => setSys({ ...sys, privacyPolicyText: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Terms & Conditions</label>
            <textarea
              rows={5}
              value={sys.termsText}
              onChange={(e) => setSys({ ...sys, termsText: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl blue-gradient-bg px-5 py-2.5 text-xs font-semibold text-white"
          >
            Save Policies
          </button>
        </form>
      )}

      {tab === 'audit' && (
        <div className="glass-card rounded-2xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-blue-50/70 uppercase text-slate-500 dark:bg-slate-800">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-50 dark:divide-slate-800">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-2.5">{new Date(log.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-2.5 font-mono font-semibold">{log.action}</td>
                  <td className="px-4 py-2.5">{log.entityType}</td>
                  <td className="px-4 py-2.5 font-mono">{log.ipAddress || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function NumInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold mb-1">{label}</label>
      <input
        type="number"
        step="0.01"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
      />
    </div>
  );
}

function TxtInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold mb-1">{label}</label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
      />
    </div>
  );
}

