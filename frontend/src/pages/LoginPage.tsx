import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, Phone, ShieldCheck, KeyRound, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { Footer } from '../components/Footer';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_BASE, apiFetch, ApiError } from '../lib/api';

type AuthMode = 'login' | 'forgot' | 'reset';

export function LoginPage() {
  const { admin, login, changePassword, logout } = useAuth();
  const { pushToast } = useToast();

  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Recovery states
  const [recoveryToken, setRecoveryToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [recoveryInfo, setRecoveryInfo] = useState<string | null>(null);

  // Force password change states
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const loggedIn = await login(username.trim(), password);
      if (loggedIn.mustChangePassword) {
        pushToast('warning', 'Password Update Required', 'Please set a new password for first login.');
      } else {
        pushToast('success', 'Welcome to Neuralix.ai', `Signed in as ${loggedIn.fullName}`);
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to sign in';
      pushToast('error', 'Authentication Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForceChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw !== confirmPw) {
      pushToast('error', 'Mismatch', 'New password and confirmation do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await changePassword(currentPw, newPw);
      pushToast('success', 'Password Updated', 'Your super-admin password is now active.');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to update password';
      pushToast('error', 'Update Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim() }),
      });
      setRecoveryInfo(res.message);
      setMode('reset');
      pushToast('info', 'Recovery Initiated', 'Follow the instructions to reset your password.');
    } catch (err) {
      pushToast('error', 'Request Failed', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          username: username.trim(),
          token: recoveryToken.trim(),
          newPassword: resetNewPassword,
        }),
      });
      pushToast('success', 'Password Reset', res.message);
      setMode('login');
      setPassword('');
    } catch (err) {
      pushToast('error', 'Reset Failed', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const mustChange = Boolean(admin?.mustChangePassword);
  const missingBackendOnPages =
    typeof window !== 'undefined' &&
    window.location.hostname.endsWith('github.io') &&
    API_BASE === '/api';

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#F5F8FF] dark:bg-slate-950 relative overflow-hidden">
      <div className="absolute -top-40 -right-40 h-96 w-96 rounded-full bg-blue-500/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -left-40 h-96 w-96 rounded-full bg-sky-400/15 blur-3xl pointer-events-none" />

      <div className="flex-1 flex items-center justify-center px-4 py-12 relative z-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          {/* Brand showcase */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="hidden lg:flex flex-col justify-between rounded-3xl navy-gradient-bg p-10 text-white shadow-2xl min-h-[520px]"
          >
            <div>
              <BrandLogo size="lg" lightText />
              <h1 className="mt-8 text-3xl font-bold leading-tight">
                Enterprise WhatsApp Cloud API Campaign Platform
              </h1>
              <p className="mt-4 text-sm text-blue-100 leading-relaxed">
                Import opt-in audiences, calculate exact Meta India campaign costs, dispatch bulk
                approved templates through BullMQ queues, and monitor live delivery & billing
                analytics in real time.
              </p>
            </div>

            <div className="space-y-3 pt-8 border-t border-white/15 text-xs text-blue-100">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-sky-300 shrink-0" />
                <span>Argon2id password hashing, AES-256-GCM encrypted Meta tokens & HTTP-only cookies</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-sky-300 shrink-0" />
                <span>Official Meta WhatsApp Business Cloud API & signed webhook verification</span>
              </div>
            </div>
          </motion.div>

          {/* Auth Card */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card rounded-3xl p-7 sm:p-9 shadow-xl"
          >
            <div className="lg:hidden mb-6">
              <BrandLogo />
            </div>

            {mustChange ? (
              <form onSubmit={handleForceChange} className="space-y-5">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                    <KeyRound className="h-3.5 w-3.5" /> First Login Security Policy
                  </span>
                  <h2 className="mt-3 text-2xl font-bold text-[#102A56] dark:text-white">
                    Change Initial Password
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    For security, you must update your administrator password before accessing the
                    dashboard.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    New Password (min 8 chars, 1 uppercase, 1 number)
                  </label>
                  <input
                    type="password"
                    required
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 rounded-xl blue-gradient-bg py-2.5 text-sm font-semibold text-white shadow-glow hover:opacity-95 disabled:opacity-60 transition"
                  >
                    {submitting ? 'Updating...' : 'Save New Password'}
                  </button>
                  <button
                    type="button"
                    onClick={logout}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    Logout
                  </button>
                </div>
              </form>
            ) : mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-5">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold text-[#2563EB] dark:bg-blue-950/60 dark:text-sky-300 mb-3">
                    <ShieldCheck className="h-3.5 w-3.5" /> Private Owner Console
                  </span>
                  {missingBackendOnPages && (
                    <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                      <strong>Backend Not Connected:</strong> Static GitHub Pages cannot run Node.js
                      or PostgreSQL. Deploy <code className="font-mono">backend/</code> (see{' '}
                      <code className="font-mono">render.yaml</code>) and set{' '}
                      <code className="font-mono">VITE_API_URL</code> in GitHub Actions Variables.
                    </div>
                  )}
                  <h2 className="text-2xl font-bold text-[#102A56] dark:text-white">
                    Administrator Sign In
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Single-owner restricted portal. Sign in using your registered mobile number or username.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Username / Mobile Number
                  </label>
                  <div className="relative">
                    <Phone className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      placeholder="Enter username or mobile"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 py-2.5 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Rate-limited & encrypted session</span>
                  <button
                    type="button"
                    onClick={() => setMode('forgot')}
                    className="font-semibold text-[#2563EB] hover:underline dark:text-sky-400"
                  >
                    Forgot password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl blue-gradient-bg py-3 text-sm font-semibold text-white shadow-glow hover:opacity-95 disabled:opacity-60 transition"
                >
                  <span>{submitting ? 'Signing in...' : 'Sign In to Dashboard'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : mode === 'forgot' ? (
              <form onSubmit={handleForgot} className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-[#102A56] dark:text-white">
                    Admin Password Recovery
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Request a secure recovery token for your administrator account.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Username / Mobile
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 rounded-xl blue-gradient-bg py-2.5 text-sm font-semibold text-white shadow-glow"
                  >
                    {submitting ? 'Sending...' : 'Request Recovery Token'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium dark:border-slate-700"
                  >
                    Back
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setMode('reset')}
                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Already have a recovery token? Reset password
                </button>
              </form>
            ) : (
              <form onSubmit={handleReset} className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-[#102A56] dark:text-white">
                    Reset Administrator Password
                  </h2>
                  {recoveryInfo && (
                    <p className="mt-2 rounded-xl bg-blue-50 p-3 text-xs text-blue-800 dark:bg-blue-950/60 dark:text-blue-200">
                      {recoveryInfo}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Username / Mobile
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Recovery Token
                  </label>
                  <input
                    type="text"
                    required
                    value={recoveryToken}
                    onChange={(e) => setRecoveryToken(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 rounded-xl blue-gradient-bg py-2.5 text-sm font-semibold text-white shadow-glow"
                  >
                    {submitting ? 'Resetting...' : 'Reset Password'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium dark:border-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto w-full px-4">
        <Footer />
      </div>
    </div>
  );
}

