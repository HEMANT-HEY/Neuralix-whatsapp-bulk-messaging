import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

function resolveDateRange(
  range?: string,
  fromStr?: string,
  toStr?: string,
): { start: Date; end: Date } {
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  switch (range) {
    case 'today':
      return { start: startOfToday, end: endOfToday };
    case 'yesterday': {
      const yStart = new Date(startOfToday);
      yStart.setDate(yStart.getDate() - 1);
      const yEnd = new Date(startOfToday);
      yEnd.setMilliseconds(-1);
      return { start: yStart, end: yEnd };
    }
    case '7d': {
      const d7 = new Date(startOfToday);
      d7.setDate(d7.getDate() - 6);
      return { start: d7, end: endOfToday };
    }
    case 'custom': {
      const s = fromStr ? new Date(fromStr) : new Date(startOfToday.getTime() - 29 * 86400000);
      const e = toStr ? new Date(toStr) : endOfToday;
      if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime())) {
        e.setHours(23, 59, 59, 999);
        return { start: s, end: e };
      }
      return { start: new Date(startOfToday.getTime() - 29 * 86400000), end: endOfToday };
    }
    case '30d':
    default: {
      const d30 = new Date(startOfToday);
      d30.setDate(d30.getDate() - 29);
      return { start: d30, end: endOfToday };
    }
  }
}

router.get('/overview', async (req, res, next) => {
  try {
    const businessId = req.auth!.businessId;
    const range = typeof req.query.range === 'string' ? req.query.range : '30d';
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;

    const { start, end } = resolveDateRange(range, from, to);

    const [
      totalCampaigns,
      totalContacts,
      optedInContacts,
      campaignsInRange,
      messageStatusGroups,
      messagesInRange,
      whatsappAccount,
      business,
    ] = await Promise.all([
      prisma.campaign.count({
        where: { businessId, createdAt: { gte: start, lte: end } },
      }),
      prisma.contact.count({ where: { businessId } }),
      prisma.contact.count({ where: { businessId, optInStatus: 'OPTED_IN' } }),
      prisma.campaign.findMany({
        where: { businessId, createdAt: { gte: start, lte: end } },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          category: true,
          status: true,
          totalRecipients: true,
          sentCount: true,
          deliveredCount: true,
          readCount: true,
          failedCount: true,
          estimatedTotalCost: true,
          actualTotalCost: true,
          actualMetaCost: true,
          actualProviderCost: true,
          customerBilledAmount: true,
          grossMargin: true,
          createdAt: true,
        },
      }),
      prisma.message.groupBy({
        by: ['status'],
        where: { businessId, createdAt: { gte: start, lte: end } },
        _count: { _all: true },
      }),
      prisma.message.findMany({
        where: { businessId, createdAt: { gte: start, lte: end } },
        select: {
          status: true,
          createdAt: true,
          actualCost: true,
          estimatedCost: true,
        },
      }),
      prisma.whatsAppAccount.findFirst({
        where: { businessId },
        orderBy: { updatedAt: 'desc' },
        select: {
          status: true,
          displayPhoneNumber: true,
          verifiedName: true,
          sandboxMode: true,
          messagingLimitTier: true,
          qualityRating: true,
        },
      }),
      prisma.business.findUnique({
        where: { id: businessId },
        select: { walletBalance: true, currency: true, minimumWalletBalance: true },
      }),
    ]);

    const statusCounts: Record<string, number> = {
      QUEUED: 0,
      SENT: 0,
      DELIVERED: 0,
      READ: 0,
      FAILED: 0,
    };
    for (const g of messageStatusGroups) {
      statusCounts[g.status] = g._count._all;
    }

    const totalMessagesSent = statusCounts.SENT + statusCounts.DELIVERED + statusCounts.READ;
    const deliveredMessages = statusCounts.DELIVERED + statusCounts.READ;
    const readMessages = statusCounts.READ;
    const failedMessages = statusCounts.FAILED;
    const pendingMessages = statusCounts.QUEUED;

    let totalApiSpending = 0;
    let estimatedCampaignCosts = 0;
    let totalCustomerBilling = 0;
    let grossMargin = 0;

    for (const c of campaignsInRange) {
      totalApiSpending += Number(c.actualMetaCost) + Number(c.actualProviderCost);
      estimatedCampaignCosts += Number(c.estimatedTotalCost);
      totalCustomerBilling += Number(c.customerBilledAmount);
      grossMargin += Number(c.grossMargin);
    }

    // Group daily series from actual message records
    const dayMap = new Map<
      string,
      { date: string; sent: number; delivered: number; read: number; failed: number; spend: number }
    >();

    for (const m of messagesInRange) {
      const dateKey = m.createdAt.toISOString().slice(0, 10);
      if (!dayMap.has(dateKey)) {
        dayMap.set(dateKey, {
          date: dateKey,
          sent: 0,
          delivered: 0,
          read: 0,
          failed: 0,
          spend: 0,
        });
      }
      const bucket = dayMap.get(dateKey)!;
      if (m.status === 'SENT' || m.status === 'DELIVERED' || m.status === 'READ') bucket.sent += 1;
      if (m.status === 'DELIVERED' || m.status === 'READ') bucket.delivered += 1;
      if (m.status === 'READ') bucket.read += 1;
      if (m.status === 'FAILED') bucket.failed += 1;
      bucket.spend += Number(m.actualCost ?? 0);
    }

    const dailySeries = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    const campaignPerformance = campaignsInRange.slice(0, 8).map((c) => ({
      id: c.id,
      name: c.name,
      category: c.category,
      status: c.status,
      sent: c.sentCount,
      delivered: c.deliveredCount,
      read: c.readCount,
      failed: c.failedCount,
      estimatedCost: Number(c.estimatedTotalCost),
      actualCost: Number(c.actualTotalCost),
      billing: Number(c.customerBilledAmount),
      margin: Number(c.grossMargin),
    }));

    res.json({
      dateRange: { start: start.toISOString(), end: end.toISOString(), range },
      kpis: {
        totalCampaigns,
        totalContacts,
        optedInContacts,
        totalMessagesSent,
        deliveredMessages,
        readMessages,
        failedMessages,
        pendingMessages,
        totalApiSpending: Math.round(totalApiSpending * 100) / 100,
        estimatedCampaignCosts: Math.round(estimatedCampaignCosts * 100) / 100,
        totalCustomerBilling: Math.round(totalCustomerBilling * 100) / 100,
        grossMargin: Math.round(grossMargin * 100) / 100,
        walletBalance: Number(business?.walletBalance ?? 0),
        minimumWalletBalance: Number(business?.minimumWalletBalance ?? 500),
        currency: business?.currency || 'INR',
      },
      whatsappAccount: whatsappAccount ?? {
        status: 'DISCONNECTED',
        displayPhoneNumber: null,
        verifiedName: null,
        sandboxMode: true,
        messagingLimitTier: null,
        qualityRating: null,
      },
      charts: {
        dailySeries,
        deliveryBreakdown: [
          { name: 'Delivered', value: deliveredMessages, color: '#16A34A' },
          { name: 'Read', value: readMessages, color: '#2563EB' },
          { name: 'Failed', value: failedMessages, color: '#EF4444' },
          { name: 'Pending', value: pendingMessages, color: '#F59E0B' },
        ].filter((item) => item.value > 0),
        campaignPerformance,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;

