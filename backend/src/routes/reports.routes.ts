import { Router } from 'express';
import { MessageStatus, Prisma } from '@prisma/client';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { maskPhoneNumber } from '../utils/crypto';

const router = Router();
router.use(requireAuth);

router.get('/messages', async (req, res, next) => {
  try {
    const businessId = req.auth!.businessId;
    const campaignId = typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 30)));

    const settings = await prisma.systemSetting.findUnique({
      where: { businessId },
      select: { maskPhoneNumbers: true },
    });
    const shouldMask = settings?.maskPhoneNumbers ?? true;

    const where: Prisma.MessageWhereInput = {
      businessId,
      ...(campaignId ? { campaignId } : {}),
      ...(status && Object.values(MessageStatus).includes(status as MessageStatus)
        ? { status: status as MessageStatus }
        : {}),
      ...(search
        ? {
            OR: [
              { customerName: { contains: search, mode: 'insensitive' } },
              { phoneE164: { contains: search, mode: 'insensitive' } },
              { metaMessageId: { contains: search, mode: 'insensitive' } },
              { templateName: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.message.count({ where }),
      prisma.message.findMany({
        where,
        include: {
          campaign: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    res.json({
      total,
      page,
      pageSize,
      items: items.map((m) => ({
        id: m.id,
        campaignId: m.campaignId,
        campaignName: m.campaign.name,
        customerName: m.customerName,
        phoneNumber: shouldMask ? maskPhoneNumber(m.phoneE164) : m.phoneE164,
        templateName: m.templateName,
        metaMessageId: m.metaMessageId,
        status: m.status,
        errorReason: m.errorReason,
        estimatedCost: Number(m.estimatedCost),
        actualCost: m.actualCost !== null ? Number(m.actualCost) : null,
        queuedAt: m.queuedAt,
        sentAt: m.sentAt,
        deliveredAt: m.deliveredAt,
        readAt: m.readAt,
        failedAt: m.failedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/analytics', async (req, res, next) => {
  try {
    const businessId = req.auth!.businessId;
    const from = typeof req.query.from === 'string' ? new Date(req.query.from) : null;
    const to = typeof req.query.to === 'string' ? new Date(req.query.to) : null;
    const campaignId = typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined;

    const where: Prisma.CampaignWhereInput = {
      businessId,
      ...(campaignId ? { id: campaignId } : {}),
      ...(from && !Number.isNaN(from.getTime())
        ? { createdAt: { gte: from, ...(to && !Number.isNaN(to.getTime()) ? { lte: to } : {}) } }
        : {}),
    };

    const campaigns = await prisma.campaign.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    const summary = campaigns.reduce(
      (acc, c) => {
        acc.totalRecipients += c.totalRecipients;
        acc.totalQueued += c.queuedCount;
        acc.totalSent += c.sentCount;
        acc.totalDelivered += c.deliveredCount;
        acc.totalRead += c.readCount;
        acc.totalFailed += c.failedCount;
        acc.actualApiCharges += Number(c.actualMetaCost) + Number(c.actualProviderCost);
        acc.estimatedTotalCost += Number(c.estimatedTotalCost);
        acc.actualTotalCost += Number(c.actualTotalCost);
        acc.totalCustomerBilling += Number(c.customerBilledAmount);
        acc.grossMargin += Number(c.grossMargin);
        return acc;
      },
      {
        totalRecipients: 0,
        totalQueued: 0,
        totalSent: 0,
        totalDelivered: 0,
        totalRead: 0,
        totalFailed: 0,
        actualApiCharges: 0,
        estimatedTotalCost: 0,
        actualTotalCost: 0,
        totalCustomerBilling: 0,
        grossMargin: 0,
      },
    );

    const deliveryRate =
      summary.totalSent > 0
        ? Math.round((summary.totalDelivered / summary.totalSent) * 10000) / 100
        : 0;
    const readRate =
      summary.totalDelivered > 0
        ? Math.round((summary.totalRead / summary.totalDelivered) * 10000) / 100
        : 0;

    res.json({
      summary: {
        ...summary,
        deliveryRate,
        readRate,
      },
      campaigns: campaigns.map((c) => ({
        id: c.id,
        name: c.name,
        category: c.category,
        status: c.status,
        totalRecipients: c.totalRecipients,
        queuedCount: c.queuedCount,
        sentCount: c.sentCount,
        deliveredCount: c.deliveredCount,
        readCount: c.readCount,
        failedCount: c.failedCount,
        deliveryRate:
          c.sentCount > 0 ? Math.round((c.deliveredCount / c.sentCount) * 10000) / 100 : 0,
        readRate:
          c.deliveredCount > 0 ? Math.round((c.readCount / c.deliveredCount) * 10000) / 100 : 0,
        estimatedTotalCost: Number(c.estimatedTotalCost),
        actualTotalCost: Number(c.actualTotalCost),
        customerBilledAmount: Number(c.customerBilledAmount),
        grossMargin: Number(c.grossMargin),
        createdAt: c.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/campaigns/export', async (req, res, next) => {
  try {
    const businessId = req.auth!.businessId;
    const format = typeof req.query.format === 'string' ? req.query.format.toLowerCase() : 'csv';
    const campaignId = typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined;

    const campaigns = await prisma.campaign.findMany({
      where: { businessId, ...(campaignId ? { id: campaignId } : {}) },
      orderBy: { createdAt: 'desc' },
    });

    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Campaign Report');
      ws.columns = [
        { header: 'Campaign Name', key: 'name', width: 28 },
        { header: 'Category', key: 'category', width: 16 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Recipients', key: 'totalRecipients', width: 12 },
        { header: 'Sent', key: 'sentCount', width: 10 },
        { header: 'Delivered', key: 'deliveredCount', width: 12 },
        { header: 'Read', key: 'readCount', width: 10 },
        { header: 'Failed', key: 'failedCount', width: 10 },
        { header: 'Estimated Cost', key: 'estimatedTotalCost', width: 16 },
        { header: 'Actual Cost', key: 'actualTotalCost', width: 16 },
        { header: 'Customer Billing', key: 'customerBilledAmount', width: 16 },
        { header: 'Gross Margin', key: 'grossMargin', width: 14 },
      ];
      for (const c of campaigns) {
        ws.addRow({
          name: c.name,
          category: c.category,
          status: c.status,
          totalRecipients: c.totalRecipients,
          sentCount: c.sentCount,
          deliveredCount: c.deliveredCount,
          readCount: c.readCount,
          failedCount: c.failedCount,
          estimatedTotalCost: Number(c.estimatedTotalCost),
          actualTotalCost: Number(c.actualTotalCost),
          customerBilledAmount: Number(c.customerBilledAmount),
          grossMargin: Number(c.grossMargin),
        });
      }
      const buffer = await wb.xlsx.writeBuffer();
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', 'attachment; filename="neuralix-campaign-report.xlsx"');
      res.send(Buffer.from(buffer));
      return;
    }

    if (format === 'pdf') {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="neuralix-campaign-report.pdf"');
      doc.pipe(res);

      doc.fontSize(18).fillColor('#102A56').text('Neuralix.ai – Campaign Analytics Report');
      doc
        .fontSize(10)
        .fillColor('#475569')
        .text(`Generated: ${new Date().toISOString()} | Developed by Neuralix Apps Solutions`);
      doc.moveDown();

      if (campaigns.length === 0) {
        doc.fontSize(12).text('No campaigns recorded for the selected criteria.');
      } else {
        for (const c of campaigns) {
          doc
            .fontSize(11)
            .fillColor('#0F172A')
            .text(`${c.name} (${c.category} • ${c.status})`);
          doc
            .fontSize(9)
            .fillColor('#334155')
            .text(
              `Recipients: ${c.totalRecipients} | Sent: ${c.sentCount} | Delivered: ${c.deliveredCount} | Read: ${c.readCount} | Failed: ${c.failedCount}`,
            );
          doc.text(
            `Estimated: INR ${Number(c.estimatedTotalCost).toFixed(2)} | Actual: INR ${Number(c.actualTotalCost).toFixed(2)} | Billing: INR ${Number(c.customerBilledAmount).toFixed(2)} | Margin: INR ${Number(c.grossMargin).toFixed(2)}`,
          );
          doc.moveDown(0.7);
        }
      }

      doc.end();
      return;
    }

    const header =
      'Campaign Name,Category,Status,Recipients,Sent,Delivered,Read,Failed,Estimated Cost,Actual Cost,Customer Billing,Gross Margin';
    const lines = campaigns.map((c) =>
      [
        `"${c.name.replace(/"/g, '""')}"`,
        c.category,
        c.status,
        c.totalRecipients,
        c.sentCount,
        c.deliveredCount,
        c.readCount,
        c.failedCount,
        Number(c.estimatedTotalCost).toFixed(2),
        Number(c.actualTotalCost).toFixed(2),
        Number(c.customerBilledAmount).toFixed(2),
        Number(c.grossMargin).toFixed(2),
      ].join(','),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="neuralix-campaign-report.csv"');
    res.send([header, ...lines].join('\n'));
  } catch (err) {
    next(err);
  }
});

export default router;

