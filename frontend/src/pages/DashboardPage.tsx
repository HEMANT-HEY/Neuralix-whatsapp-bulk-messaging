import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Send,
  Users,
  CheckCheck,
  Eye,
  AlertTriangle,
  Clock,
  IndianRupee,
  TrendingUp,
  Megaphone,
  MessageSquareCode,
  Calendar,
  Plus,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { apiFetch } from '../lib/api';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { CardSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import { useToast } from '../context/ToastContext';

interface OverviewResponse {
  kpis: {
    totalCampaigns: number;
    totalContacts: number;
    optedInContacts: number;
    totalMessagesSent: number;
    deliveredMessages: number;
    readMessages: number;
    failedMessages: number;
    pendingMessages: number;
    totalApiSpending: number;
    estimatedCampaignCosts: number;
    totalCustomerBilling: number;
    grossMargin: number;
    walletBalance: number;
    currency: string;
  };
  whatsappAccount: {
    status: string;
    displayPhoneNumber: string | null;
    verifiedName: string | null;
    sandboxMode: boolean;
    messagingLimitTier: string | null;
  };
  charts: {
    dailySeries: Array<{
      date: string;
      sent: number;
      delivered: number;
      read: number;
      failed: number;
      spend: number;
    }>;
    deliveryBreakdown: Array<{ name: string; value: number; color: string }>;
    campaignPerformance: Array<{
      id: string;
      name: string;
      sent: number;
      delivered: number;
      read: number;
      failed: number;
      estimatedCost: number;
      actualCost: number;
      billing: number;
      margin: number;
    }>;
  };
}

const DATE_RANGES = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: '7d', label: 'Last 7 Days' },
  { key: '30d', label: 'Last 30 Days' },
  { key: 'custom', label: 'Custom Range' },
] as const;

export function DashboardPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [range, setRange] = useState<string>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ range });
      if (range === 'custom' && customFrom) params.set('from', customFrom);
      if (range === 'custom' && customTo) params.set('to', customTo);
      const res = await apiFetch<OverviewResponse>(`/dashboard/overview?${params.toString()}`);
      setData(res);
    } catch (err) {
      pushToast('error', 'Failed to load analytics', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [range, customFrom, customTo, pushToast]);

  useEffect(() => {
    if (range !== 'custom' || (customFrom && customTo)) {
      loadOverview();
    }
  }, [loadOverview, range, customFrom, customTo]);

  const kpis = data?.kpis;
  const currency = kpis?.currency || 'INR';

  const statusColor = (status?: string) => {
    switch (status) {
      case 'CONNECTED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
      case 'SANDBOX':
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
      case 'ERROR':
        return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Date Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102A56] dark:text-white">
            Campaign & Messaging Overview
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real-time database-backed WhatsApp Cloud API delivery, cost, and margin analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-white/90 p-1.5 border border-blue-100 shadow-sm dark:bg-slate-900 dark:border-slate-800">
            {DATE_RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => setRange(r.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  range === r.key
                    ? 'blue-gradient-bg text-white shadow-sm'
                    : 'text-slate-600 hover:bg-blue-50 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {range === 'custom' && (
            <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 border border-blue-100 dark:bg-slate-900 dark:border-slate-800">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="text-xs bg-transparent outline-none"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="text-xs bg-transparent outline-none"
              />
            </div>
          )}

          <button
            onClick={() => navigate('/campaigns/new')}
            className="inline-flex items-center gap-1.5 rounded-xl blue-gradient-bg px-4 py-2 text-xs font-semibold text-white shadow-glow hover:opacity-95 transition"
          >
            <Plus className="h-4 w-4" />
            New Campaign
          </button>
        </div>
      </div>

      {/* WhatsApp Account Status Banner */}
      {data && (
        <div className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center dark:bg-blue-950/60 dark:text-sky-400">
              <MessageSquareCode className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#102A56] dark:text-white">
                  WhatsApp Cloud API Status:
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusColor(
                    data.whatsappAccount.status,
                  )}`}
                >
                  {data.whatsappAccount.status}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {data.whatsappAccount.displayPhoneNumber
                  ? `${data.whatsappAccount.verifiedName || 'Business'} (${data.whatsappAccount.displayPhoneNumber}) • Tier: ${data.whatsappAccount.messagingLimitTier || 'Standard'}`
                  : 'Configure your Meta WhatsApp Business Account credentials to enable live campaign dispatch.'}
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate('/whatsapp')}
            className="rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#2563EB] hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400 transition shrink-0"
          >
            Manage Integration
          </button>
        </div>
      )}

      {/* KPI Cards */}
      {loading ? (
        <CardSkeleton count={8} />
      ) : kpis ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              title="Total Campaigns"
              value={kpis.totalCampaigns}
              subtitle="Created in selected period"
              icon={Megaphone}
              accent="blue"
            />
            <StatCard
              title="Total Contacts"
              value={kpis.totalContacts}
              subtitle={`${kpis.optedInContacts} opted-in for WhatsApp`}
              icon={Users}
              accent="sky"
            />
            <StatCard
              title="Total Messages Sent"
              value={kpis.totalMessagesSent}
              subtitle={`${kpis.pendingMessages} currently queued`}
              icon={Send}
              accent="indigo"
            />
            <StatCard
              title="Successfully Delivered"
              value={kpis.deliveredMessages}
              subtitle="Confirmed by Meta webhooks"
              icon={CheckCheck}
              accent="emerald"
            />
            <StatCard
              title="Read Messages"
              value={kpis.readMessages}
              subtitle="Verified read receipts"
              icon={Eye}
              accent="blue"
            />
            <StatCard
              title="Failed / Pending"
              value={kpis.failedMessages}
              subtitle={`${kpis.pendingMessages} pending in queue`}
              icon={kpis.failedMessages > 0 ? AlertTriangle : Clock}
              accent={kpis.failedMessages > 0 ? 'red' : 'amber'}
            />
            <StatCard
              title="Estimated vs Actual Spend"
              value={kpis.totalApiSpending}
              decimals={2}
              prefix={`${currency} `}
              subtitle={`Est. ${currency} ${kpis.estimatedCampaignCosts.toFixed(2)}`}
              icon={IndianRupee}
              accent="amber"
            />
            <StatCard
              title="Customer Billing & Margin"
              value={kpis.totalCustomerBilling}
              decimals={2}
              prefix={`${currency} `}
              subtitle={`Gross Margin: ${currency} ${kpis.grossMargin.toFixed(2)}`}
              icon={TrendingUp}
              accent="emerald"
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 glass-card rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-[#102A56] dark:text-white">
                    Messages Sent & Daily Usage
                  </h2>
                  <p className="text-xs text-slate-500">
                    Real message progression over the selected date range
                  </p>
                </div>
              </div>

              {data.charts.dailySeries.length === 0 ? (
                <EmptyState
                  icon={Send}
                  title="No message traffic recorded yet"
                  description="Once you launch a campaign and receive Meta Cloud API responses, daily sent, delivered, and read trends appear here."
                  actionLabel="Create First Campaign"
                  onAction={() => navigate('/campaigns/new')}
                />
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.charts.dailySeries}>
                      <defs>
                        <linearGradient id="sentGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2563EB" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="delivGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#16A34A" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.5} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Area
                        type="monotone"
                        dataKey="sent"
                        name="Sent"
                        stroke="#2563EB"
                        fillOpacity={1}
                        fill="url(#sentGrad)"
                      />
                      <Area
                        type="monotone"
                        dataKey="delivered"
                        name="Delivered"
                        stroke="#16A34A"
                        fillOpacity={1}
                        fill="url(#delivGrad)"
                      />
                      <Area
                        type="monotone"
                        dataKey="read"
                        name="Read"
                        stroke="#0EA5E9"
                        fillOpacity={0.1}
                        fill="#0EA5E9"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="glass-card rounded-2xl p-6">
              <h2 className="text-base font-bold text-[#102A56] dark:text-white">
                Delivery Success vs Failure
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Live distribution from webhook status events
              </p>

              {data.charts.deliveryBreakdown.length === 0 ? (
                <div className="h-64 flex flex-col items-center justify-center text-center text-slate-400 text-sm">
                  No delivery status events yet.
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.charts.deliveryBreakdown}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={55}
                        outerRadius={88}
                        paddingAngle={4}
                      >
                        {data.charts.deliveryBreakdown.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Campaign Spending & Performance */}
          <div className="glass-card rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-[#102A56] dark:text-white">
                  Campaign Performance & Spending Comparison
                </h2>
                <p className="text-xs text-slate-500">
                  Estimated vs actual Meta spending and customer billing per campaign
                </p>
              </div>
              <button
                onClick={() => navigate('/campaigns')}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                View all campaigns
              </button>
            </div>

            {data.charts.campaignPerformance.length === 0 ? (
              <EmptyState
                icon={Megaphone}
                title="No campaigns in this date range"
                description="Create your first WhatsApp campaign to track estimated vs actual costs and real delivery metrics."
                actionLabel="Launch Cost Calculator"
                onAction={() => navigate('/calculator')}
              />
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.campaignPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.5} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="estimatedCost" name="Estimated Cost" fill="#0EA5E9" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="actualCost" name="Actual Cost" fill="#2563EB" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="billing" name="Customer Billing" fill="#16A34A" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent,
  decimals = 0,
  prefix = '',
}: {
  title: string;
  value: number;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: 'blue' | 'sky' | 'indigo' | 'emerald' | 'amber' | 'red';
  decimals?: number;
  prefix?: string;
}) {
  const accentMap = {
    blue: 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-sky-400',
    sky: 'bg-sky-50 text-[#0EA5E9] dark:bg-sky-950/60 dark:text-sky-300',
    indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
    emerald: 'bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/60 dark:text-emerald-400',
    amber: 'bg-amber-50 text-[#F59E0B] dark:bg-amber-950/60 dark:text-amber-400',
    red: 'bg-red-50 text-[#EF4444] dark:bg-red-950/60 dark:text-red-400',
  }[accent];

  return (
    <div className="glass-card rounded-2xl p-5 hover:-translate-y-0.5 transition-transform duration-200">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{title}</p>
          <p className="mt-2 text-2xl font-bold text-[#102A56] dark:text-white tracking-tight">
            <AnimatedCounter value={value} decimals={decimals} prefix={prefix} />
          </p>
        </div>
        <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${accentMap}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
    </div>
  );
}

