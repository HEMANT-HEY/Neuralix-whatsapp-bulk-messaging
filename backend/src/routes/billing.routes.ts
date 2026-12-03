import { Router } from 'express';
import { InvoiceStatus } from '@prisma/client';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { logAudit } from '../services/auditService';
import { createInvoice, creditWallet } from '../services/walletService';

const router = Router();
router.use(requireAuth);

const rechargeSchema = z.object({
  amount: z.coerce.number().positive('Amount must be positive').max(10_000_000),
  referenceNo: z.string().trim().optional(),
  description: z.string().trim().min(2).default('Admin Wallet Recharge'),
});

const invoiceSchema = z.object({
  campaignId: z.string().optional(),
  clientName: z.string().trim().min(2, 'Client name is required'),
  clientGstin: z.string().trim().optional(),
  clientEmail: z.string().trim().email().optional().or(z.literal('')),
  gstRate: z.coerce.number().min(0).max(100).default(18),
  lineItems: z
    .array(
      z.object({
        description: z.string().trim().min(1),
        quantity: z.coerce.number().positive(),
        unitPrice: z.coerce.number().min(0),
      }),
    )
    .min(1),
  notes: z.string().trim().optional(),
});

router.get('/wallet', async (req, res, next) => {
  try {
    const businessId = req.auth!.businessId;
    const [business, transactions, settings] = await Promise.all([
      prisma.business.findUnique({
        where: { id: businessId },
        select: { walletBalance: true, minimumWalletBalance: true, currency: true },
      }),
      prisma.walletTransaction.findMany({
        where: { businessId },
        include: {
          campaign: { select: { id: true, name: true } },
          admin: { select: { fullName: true, username: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.systemSetting.findUnique({
        where: { businessId },
        select: { minimumWalletBalance: true },
      }),
    ]);

    res.json({
      balance: Number(business?.walletBalance ?? 0),
      minimumBalance: Number(settings?.minimumWalletBalance ?? business?.minimumWalletBalance ?? 500),
      currency: business?.currency || 'INR',
      transactions: transactions.map((t) => ({
        ...t,
        amount: Number(t.amount),
        balanceBefore: Number(t.balanceBefore),
        balanceAfter: Number(t.balanceAfter),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/wallet/recharge', async (req, res, next) => {
  try {
    const parsed = rechargeSchema.parse(req.body);
    const tx = await creditWallet({
      businessId: req.auth!.businessId,
      adminId: req.auth!.adminId,
      amount: parsed.amount,
      referenceNo: parsed.referenceNo,
      description: parsed.description,
    });

    await logAudit({
      businessId: req.auth!.businessId,
      adminId: req.auth!.adminId,
      action: 'WALLET_RECHARGED',
      entityType: 'WalletTransaction',
      entityId: tx.id,
      metadata: { amount: parsed.amount, referenceNo: parsed.referenceNo },
      ipAddress: req.ip,
    });

    res.status(201).json({
      transaction: {
        ...tx,
        amount: Number(tx.amount),
        balanceBefore: Number(tx.balanceBefore),
        balanceAfter: Number(tx.balanceAfter),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/invoices', async (req, res, next) => {
  try {
    const invoices = await prisma.invoice.findMany({
      where: { businessId: req.auth!.businessId },
      include: { campaign: { select: { id: true, name: true } } },
      orderBy: { issuedAt: 'desc' },
    });

    res.json({
      invoices: invoices.map((inv) => ({
        ...inv,
        subtotal: Number(inv.subtotal),
        gstRate: Number(inv.gstRate),
        gstAmount: Number(inv.gstAmount),
        totalAmount: Number(inv.totalAmount),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/invoices', async (req, res, next) => {
  try {
    const parsed = invoiceSchema.parse(req.body);
    const invoice = await createInvoice({
      businessId: req.auth!.businessId,
      campaignId: parsed.campaignId,
      clientName: parsed.clientName,
      clientGstin: parsed.clientGstin,
      clientEmail: parsed.clientEmail || undefined,
      gstRate: parsed.gstRate,
      lineItems: parsed.lineItems,
      notes: parsed.notes,
    });

    await logAudit({
      businessId: req.auth!.businessId,
      adminId: req.auth!.adminId,
      action: 'INVOICE_CREATED',
      entityType: 'Invoice',
      entityId: invoice.id,
      metadata: { invoiceNumber: invoice.invoiceNumber, totalAmount: Number(invoice.totalAmount) },
      ipAddress: req.ip,
    });

    res.status(201).json({
      invoice: {
        ...invoice,
        subtotal: Number(invoice.subtotal),
        gstRate: Number(invoice.gstRate),
        gstAmount: Number(invoice.gstAmount),
        totalAmount: Number(invoice.totalAmount),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/invoices/:id/status', async (req, res, next) => {
  try {
    const status = z.nativeEnum(InvoiceStatus).parse(req.body.status);
    const existing = await prisma.invoice.findFirst({
      where: { id: req.params.id, businessId: req.auth!.businessId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }

    const updated = await prisma.invoice.update({
      where: { id: existing.id },
      data: {
        status,
        ...(status === InvoiceStatus.PAID ? { paidAt: new Date() } : {}),
      },
    });

    res.json({
      invoice: {
        ...updated,
        subtotal: Number(updated.subtotal),
        gstRate: Number(updated.gstRate),
        gstAmount: Number(updated.gstAmount),
        totalAmount: Number(updated.totalAmount),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/invoices/:id/pdf', async (req, res, next) => {
  try {
    const invoice = await prisma.invoice.findFirst({
      where: { id: req.params.id, businessId: req.auth!.businessId },
      include: { business: true },
    });
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }

    const doc = new PDFDocument({ margin: 45, size: 'A4' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${invoice.invoiceNumber}.pdf"`,
    );
    doc.pipe(res);

    doc.fontSize(20).fillColor('#2563EB').text('Neuralix.ai');
    doc.fontSize(10).fillColor('#475569').text(invoice.business.legalName || invoice.business.name);
    if (invoice.business.gstin) doc.text(`GSTIN: ${invoice.business.gstin}`);
    doc.moveDown();

    doc.fontSize(14).fillColor('#102A56').text(`TAX INVOICE: ${invoice.invoiceNumber}`);
    doc.fontSize(10).fillColor('#334155').text(`Status: ${invoice.status}`);
    doc.text(`Issued: ${invoice.issuedAt.toISOString().slice(0, 10)}`);
    doc.moveDown();

    doc.fontSize(11).fillColor('#0F172A').text(`Bill To: ${invoice.clientName}`);
    if (invoice.clientGstin) doc.fontSize(10).text(`Client GSTIN: ${invoice.clientGstin}`);
    if (invoice.clientEmail) doc.fontSize(10).text(`Email: ${invoice.clientEmail}`);
    doc.moveDown();

    const items = Array.isArray(invoice.lineItemsJson)
      ? (invoice.lineItemsJson as Array<{ description: string; quantity: number; unitPrice: number }>)
      : [];

    for (const item of items) {
      const lineTotal = (Number(item.quantity) * Number(item.unitPrice)).toFixed(2);
      doc
        .fontSize(10)
        .text(
          `${item.description}  —  Qty: ${item.quantity} × ${invoice.currency} ${Number(item.unitPrice).toFixed(2)} = ${invoice.currency} ${lineTotal}`,
        );
    }

    doc.moveDown();
    doc.text(`Subtotal: ${invoice.currency} ${Number(invoice.subtotal).toFixed(2)}`);
    doc.text(
      `GST (${Number(invoice.gstRate).toFixed(2)}%): ${invoice.currency} ${Number(invoice.gstAmount).toFixed(2)}`,
    );
    doc
      .fontSize(12)
      .fillColor('#102A56')
      .text(`Total Amount: ${invoice.currency} ${Number(invoice.totalAmount).toFixed(2)}`);
    doc.moveDown(2);
    doc
      .fontSize(9)
      .fillColor('#64748B')
      .text('Developed by Neuralix Apps Solutions');

    doc.end();
  } catch (err) {
    next(err);
  }
});

export default router;

