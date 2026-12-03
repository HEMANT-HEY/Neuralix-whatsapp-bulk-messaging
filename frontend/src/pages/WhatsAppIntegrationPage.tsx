import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  AlertCircle,
  Shield,
  RefreshCw,
  Unplug,
  Webhook,
  Copy,
  Sparkles,
  Building2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface WhatsAppAccountView {
  id: string;
  metaBusinessAccountId: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  appId: string | null;
  hasAccessToken: boolean;
  hasAppSecret: boolean;
  hasWebhookVerifyToken: boolean;
  status: string;
  sandboxMode: boolean;
  messagingLimitTier: string | null;
  qualityRating: string | null;
  webhookSubscribed: boolean;
  lastVerifiedAt: string | null;
  lastError: string | null;
  embeddedSignupEnabled: boolean;
  embeddedSignupConfigId: string | null;
  webhookCallbackUrl: string;
}

export function WhatsAppIntegrationPage() {
  const { admin } = useAuth();
  const { pushToast } = useToast();
  const [account, setAccount] = useState<WhatsAppAccountView | null>(null);
  const [callbackUrl, setCallbackUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const [form, setForm] = useState({
    metaBusinessAccountId: '',
    wabaId: '',
    phoneNumberId: '',
    accessToken: '',
    webhookVerifyToken: '',
    appId: '',
    appSecret: '',
    sandboxMode: false,
    embeddedSignupEnabled: false,
    embeddedSignupConfigId: '',
  });

  const loadAccount = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ account: WhatsAppAccountView | null; webhookCallbackUrl?: string }>(
        '/whatsapp/account',
      );
      setAccount(res.account);
      setCallbackUrl(res.account?.webhookCallbackUrl || res.webhookCallbackUrl || '');
      if (res.account) {
        setForm((prev) => ({
          ...prev,
          metaBusinessAccountId: res.account!.metaBusinessAccountId,
          wabaId: res.account!.wabaId,
          phoneNumberId: res.account!.phoneNumberId,
          appId: res.account!.appId || '',
          sandboxMode: res.account!.sandboxMode,
          embeddedSignupEnabled: res.account!.embeddedSignupEnabled,
          embeddedSignupConfigId: res.account!.embeddedSignupConfigId || '',
        }));
      }
    } catch (err) {
      pushToast('error', 'Failed to load integration', (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccount();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ account: WhatsAppAccountView }>('/whatsapp/account', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setAccount(res.account);
      setForm((prev) => ({ ...prev, accessToken: '', appSecret: '', webhookVerifyToken: '' }));
      pushToast('success', 'Credentials Encrypted & Saved', 'Meta tokens are encrypted at rest with AES-256-GCM.');
    } catch (err) {
      pushToast('error', 'Save Failed', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const res = await apiFetch<{ account: WhatsAppAccountView }>('/whatsapp/verify', {
        method: 'POST',
      });
      setAccount(res.account);
      if (res.account.status === 'CONNECTED') {
        pushToast('success', 'Meta Cloud API Verified', `Connected: ${res.account.displayPhoneNumber}`);
      } else if (res.account.status === 'SANDBOX') {
        pushToast('info', 'Sandbox Mode Active', 'Live Meta sending remains disabled until Sandbox Mode is turned off.');
      } else {
        pushToast('error', 'Verification Issue', res.account.lastError || 'Check your Meta credentials.');
      }
    } catch (err) {
      pushToast('error', 'Verification Failed', (err as Error).message);
    } finally {
      setVerifying(false);
    }
  };

  const handleSubscribeWebhooks = async () => {
    try {
      const res = await apiFetch<{ account: WhatsAppAccountView }>('/whatsapp/subscribe-webhooks', {
        method: 'POST',
      });
      setAccount(res.account);
      pushToast('success', 'Webhooks Subscribed', 'WABA subscribed to delivery and read callbacks.');
    } catch (err) {
      pushToast('error', 'Subscription Failed', (err as Error).message);
    }
  };

  const handleDisconnect = async () => {
    try {
      const res = await apiFetch<{ account: WhatsAppAccountView }>('/whatsapp/disconnect', {
        method: 'POST',
      });
      setAccount(res.account);
      pushToast('warning', 'WhatsApp Disconnected', 'Encrypted access token cleared.');
    } catch (err) {
      pushToast('error', 'Disconnect Failed', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">
            WhatsApp Cloud API Integration — {admin?.businessName}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Configure this client’s dedicated Meta Business Account, WABA ID, Phone Number ID, and encrypted access token.
          </p>
        </div>
        {admin?.role === 'SUPER_ADMIN' && (
          <Link
            to="/clients"
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#2563EB] hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400 shrink-0"
          >
            <Building2 className="h-3.5 w-3.5" /> Switch / Add Client
          </Link>
        )}
      </div>

      {/* Status Card */}
      <div className="glass-card rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-sm font-semibold text-[#102A56] dark:text-white">
              Connection State:
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                account?.status === 'CONNECTED'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : account?.status === 'SANDBOX'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    : account?.status === 'ERROR'
                      ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {account?.status === 'CONNECTED' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5" />
              )}
              {account?.status || 'NOT CONFIGURED'}
            </span>
            {account?.webhookSubscribed && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-[#2563EB] dark:bg-blue-950/60 dark:text-sky-400">
                <Webhook className="h-3 w-3" /> Webhooks Subscribed
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <InfoPill label="Connected Number" value={account?.displayPhoneNumber || 'Not verified'} />
            <InfoPill label="Messaging Limit Tier" value={account?.messagingLimitTier || 'Unavailable'} />
            <InfoPill label="Quality Rating" value={account?.qualityRating || 'Unavailable'} />
          </div>

          {account?.lastError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <strong>Status Notice:</strong> {account.lastError}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-center gap-2.5 border-t lg:border-t-0 lg:border-l border-blue-100 dark:border-slate-800 pt-4 lg:pt-0 lg:pl-6">
          <button
            onClick={handleVerify}
            disabled={verifying || loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl blue-gradient-bg px-4 py-2.5 text-xs font-semibold text-white shadow-glow hover:opacity-95 disabled:opacity-60 transition"
          >
            <RefreshCw className={`h-4 w-4 ${verifying ? 'animate-spin' : ''}`} />
            {verifying ? 'Verifying with Meta...' : 'Verify Meta Connection'}
          </button>

          <button
            onClick={handleSubscribeWebhooks}
            disabled={!account || account.sandboxMode}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-xs font-semibold text-[#2563EB] hover:bg-blue-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400 transition"
          >
            <Webhook className="h-4 w-4" />
            Subscribe Webhooks
          </button>

          <button
            onClick={handleDisconnect}
            disabled={!account}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:bg-slate-800 dark:text-red-400 transition"
          >
            <Unplug className="h-4 w-4" />
            Disconnect Account
          </button>
        </div>
      </div>

      {/* Configuration Form */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <form onSubmit={handleSave} className="xl:col-span-2 glass-card rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#102A56] dark:text-white">
              Meta Cloud API Credentials
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <Shield className="h-3.5 w-3.5" /> Encrypted at rest (never exposed to browser)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              label="Meta Business Account ID"
              required
              value={form.metaBusinessAccountId}
              onChange={(v) => setForm({ ...form, metaBusinessAccountId: v })}
              placeholder="e.g. 102938475610293"
            />
            <Field
              label="WhatsApp Business Account ID (WABA ID)"
              required
              value={form.wabaId}
              onChange={(v) => setForm({ ...form, wabaId: v })}
              placeholder="e.g. 112233445566778"
            />
            <Field
              label="Phone Number ID"
              required
              value={form.phoneNumberId}
              onChange={(v) => setForm({ ...form, phoneNumberId: v })}
              placeholder="e.g. 998877665544332"
            />
            <Field
              label="Meta App ID"
              value={form.appId}
              onChange={(v) => setForm({ ...form, appId: v })}
              placeholder="Optional App ID"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              label={`Permanent System User Access Token ${account?.hasAccessToken ? '(Stored • leave blank to keep)' : ''}`}
              type="password"
              value={form.accessToken}
              onChange={(v) => setForm({ ...form, accessToken: v })}
              placeholder={account?.hasAccessToken ? '••••••••••••••••••••' : 'EAA...'}
            />
            <Field
              label={`App Secret (for webhook HMAC) ${account?.hasAppSecret ? '(Stored)' : ''}`}
              type="password"
              value={form.appSecret}
              onChange={(v) => setForm({ ...form, appSecret: v })}
              placeholder={account?.hasAppSecret ? '••••••••••••' : 'Meta App Secret'}
            />
          </div>

          <Field
            label={`Webhook Verification Token ${account?.hasWebhookVerifyToken ? '(Stored)' : ''}`}
            type="password"
            value={form.webhookVerifyToken}
            onChange={(v) => setForm({ ...form, webhookVerifyToken: v })}
            placeholder="Custom secret string configured in Meta Webhook dashboard"
          />

          <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 flex items-start justify-between gap-4 dark:border-slate-800 dark:bg-slate-800/50">
            <div>
              <p className="text-sm font-semibold text-[#102A56] dark:text-white">
                Sandbox / Demo Safety Mode
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Keep Sandbox Mode enabled while configuring and testing templates/cost calculations.
                Actual WhatsApp dispatch stays disabled until turned off with verified live credentials.
              </p>
            </div>
            <input
              type="checkbox"
              checked={form.sandboxMode}
              onChange={(e) => setForm({ ...form, sandboxMode: e.target.checked })}
              className="h-5 w-5 accent-[#2563EB] mt-1"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl blue-gradient-bg px-6 py-2.5 text-sm font-semibold text-white shadow-glow hover:opacity-95 disabled:opacity-60 transition"
          >
            {saving ? 'Encrypting & Saving...' : 'Save Integration Settings'}
          </button>
        </form>

        {/* Webhook & Embedded Signup Info */}
        <div className="space-y-6">
          <div className="glass-card rounded-2xl p-6 space-y-3">
            <h3 className="text-sm font-bold text-[#102A56] dark:text-white flex items-center gap-2">
              <Webhook className="h-4 w-4 text-[#2563EB]" />
              Meta Webhook Endpoint
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure this Callback URL in your Meta Developer App under WhatsApp &rarr; Configuration
              and subscribe to the <code className="font-mono text-[#2563EB]">messages</code> field.
            </p>
            <div className="flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-2.5">
              <code className="text-xs font-mono truncate flex-1">{callbackUrl}</code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(callbackUrl);
                  pushToast('success', 'Copied', 'Webhook callback URL copied.');
                }}
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-700"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="glass-card rounded-2xl p-6 space-y-3">
            <h3 className="text-sm font-bold text-[#102A56] dark:text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#0EA5E9]" />
              Meta Embedded Signup (SaaS Ready)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Architecture is pre-wired with multi-tenant <code className="font-mono">business_id</code>{' '}
              scoping and Embedded Signup Configuration ID storage so future clients can onboard
              their own WABAs via OAuth.
            </p>
            <Field
              label="Embedded Signup Config ID (Optional)"
              value={form.embeddedSignupConfigId}
              onChange={(v) => setForm({ ...form, embeddedSignupConfigId: v })}
              placeholder="Meta Embedded Signup Config ID"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-blue-50/60 dark:bg-slate-800/70 px-3.5 py-2.5">
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="text-sm font-semibold text-[#102A56] dark:text-white mt-0.5 truncate">{value}</p>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  required = false,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
        {label}
      </label>
      <input
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800"
      />
    </div>
  );
}

