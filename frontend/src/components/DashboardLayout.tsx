import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  MessageSquareCode,
  Users,
  UploadCloud,
  FileText,
  PlusCircle,
  Send,
  Activity,
  Calculator,
  Wallet,
  Receipt,
  BarChart3,
  Sliders,
  Settings,
  LogOut,
  Moon,
  Sun,
  Menu,
  X,
  Wifi,
  WifiOff,
  Building2,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { Footer } from './Footer';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getSocketClient } from '../lib/socket';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  superAdminOnly?: boolean;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', to: '/', icon: LayoutDashboard },
      { label: 'Analytics', to: '/analytics', icon: BarChart3 },
      { label: 'Clients & WABA', to: '/clients', icon: Building2, superAdminOnly: true },
    ],
  },
  {
    title: 'Messaging & Contacts',
    items: [
      { label: 'WhatsApp Integration', to: '/whatsapp', icon: MessageSquareCode },
      { label: 'Contacts', to: '/contacts', icon: Users },
      { label: 'Import Contacts', to: '/contacts/import', icon: UploadCloud },
      { label: 'Templates', to: '/templates', icon: FileText },
    ],
  },
  {
    title: 'Campaigns & Tracking',
    items: [
      { label: 'Create Campaign', to: '/campaigns/new', icon: PlusCircle },
      { label: 'Campaign List', to: '/campaigns', icon: Send },
      { label: 'Live Message Reports', to: '/reports/messages', icon: Activity },
      { label: 'Cost Calculator', to: '/calculator', icon: Calculator },
    ],
  },
  {
    title: 'Finance & System',
    items: [
      { label: 'Wallet', to: '/wallet', icon: Wallet },
      { label: 'Billing & Invoices', to: '/billing', icon: Receipt },
      { label: 'Pricing Settings', to: '/settings/pricing', icon: Sliders },
      { label: 'Admin Settings', to: '/settings/admin', icon: Settings },
    ],
  },
];

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { admin, clients, logout, switchClient } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const isSuperAdmin = admin?.role === 'SUPER_ADMIN';

  useEffect(() => {
    const s = getSocketClient();
    setSocketConnected(s.connected);
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
    };
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    if (path === '/campaigns') {
      return (
        location.pathname === '/campaigns' ||
        (location.pathname.startsWith('/campaigns/') && location.pathname !== '/campaigns/new')
      );
    }
    return location.pathname === path;
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between py-5 px-3.5">
      <div>
        <div className="px-2 pb-5 border-b border-blue-100/80 dark:border-slate-800">
          <BrandLogo />
        </div>

        <nav className="mt-5 space-y-5 overflow-y-auto max-h-[calc(100vh-190px)] pr-1">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.title}
              </p>
              <div className="space-y-1">
                {group.items
                  .filter((item) => !item.superAdminOnly || isSuperAdmin)
                  .map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? 'text-white'
                          : 'text-slate-600 hover:text-[#102A56] hover:bg-blue-50/70 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.div
                          layoutId="sidebarActivePill"
                          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                          className="absolute inset-0 rounded-xl blue-gradient-bg shadow-glow"
                        />
                      )}
                      <Icon className="relative z-10 h-4 w-4 shrink-0" />
                      <span className="relative z-10 truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="pt-4 border-t border-blue-100/80 dark:border-slate-800">
        <button
          onClick={logout}
          className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30 transition"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F5F8FF] dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-68 xl:w-72 shrink-0 border-r border-blue-100/80 bg-white/85 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/85 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={{ x: -290 }}
              animate={{ x: 0 }}
              exit={{ x: -290 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="fixed inset-y-0 left-0 z-50 w-72 bg-white dark:bg-slate-900 shadow-2xl lg:hidden"
            >
              <button
                onClick={() => setMobileOpen(false)}
                className="absolute right-3 top-4 p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-blue-100/80 bg-white/75 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex items-center justify-between px-4 sm:px-6 lg:px-8 h-16">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2">
                {isSuperAdmin && clients.length > 0 ? (
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-[#2563EB] hidden sm:block" />
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Active Client Workspace
                      </p>
                      <select
                        value={admin?.businessId || ''}
                        onChange={async (e) => {
                          const val = e.target.value;
                          if (val === '__new__') {
                            navigate('/clients');
                            return;
                          }
                          await switchClient(val);
                        }}
                        className="text-xs sm:text-sm font-semibold text-[#102A56] dark:text-white bg-transparent outline-none cursor-pointer pr-2"
                      >
                        {clients.map((c) => (
                          <option key={c.id} value={c.id} className="dark:bg-slate-900">
                            {c.name} {c.displayPhoneNumber ? `(${c.displayPhoneNumber})` : '(No WABA)'}
                          </option>
                        ))}
                        <option value="__new__" className="dark:bg-slate-900">
                          + Manage / Add Client...
                        </option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="hidden sm:block">
                    <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                      Workspace
                    </p>
                    <p className="text-sm font-semibold text-[#102A56] dark:text-white">
                      {admin?.businessName || 'Neuralix Apps Solutions'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              <div
                className={`hidden md:inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                  socketConnected
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {socketConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
                <span>{socketConnected ? 'Live Sync' : 'Connecting'}</span>
              </div>

              <Link
                to="/wallet"
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-blue-100 dark:bg-blue-950/50 dark:text-sky-400 transition"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span>
                  {admin?.currency || 'INR'} {(admin?.walletBalance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </Link>

              <button
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="p-2 rounded-xl border border-blue-100 bg-white text-slate-600 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 transition"
              >
                {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>

              <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-slate-200 dark:border-slate-800">
                <div className="h-8 w-8 rounded-full blue-gradient-bg text-white text-xs font-bold flex items-center justify-center">
                  {admin?.fullName?.slice(0, 2).toUpperCase() || 'AD'}
                </div>
                <div className="leading-tight">
                  <p className="text-xs font-semibold text-[#102A56] dark:text-white">
                    {admin?.fullName || 'Admin'}
                  </p>
                  <p className="text-[11px] text-slate-400">{admin?.role || 'SUPER_ADMIN'}</p>
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto flex flex-col justify-between">
          <motion.div
            key={`${admin?.businessId || 'default'}:${location.pathname}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
          <Footer />
        </main>
      </div>
    </div>
  );
}

