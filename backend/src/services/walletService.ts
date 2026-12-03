import { InvoiceStatus, Prisma, WalletTransactionType } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';

export async function creditWallet(input: {
  businessId: string;
  adminId: string;
  amount: number;
  referenceNo?: string;
  description: string;
  idempotencyKey?: string;
}) {
  if (input.amount <= 0) {
    throw new AppError('Credit amount must be greater than zero', 400);
  }

  return prisma.$transaction(async (tx) => {
    if (input.idempotencyKey) {
      const existing = await tx.walletTransaction.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) return existing;
    }

    const business = await tx.business.findUnique({
      where: { id: input.businessId },
    });
    if (!business) throw new AppError('Business not found', 404);

    const before = Number(business.walletBalance);
    const after = Math.round((before + input.amount) * 10000) / 10000;

    await tx.business.update({
      where: { id: input.businessId },
      data: { walletBalance: new Prisma.Decimal(after) },
    });

    return tx.walletTransaction.create({
      data: {
        businessId: input.businessId,
        adminId: input.adminId,
        type: WalletTransactionType.CREDIT,
        amount: new Prisma.Decimal(input.amount),
        balanceBefore: new Prisma.Decimal(before),
        balanceAfter: new Prisma.Decimal(after),
        referenceNo: input.referenceNo || null,
        description: input.description,
        idempotencyKey: input.idempotencyKey || null,
      },
    });
  });
}

export async function debitWalletAtomic(input: {
  businessId: string;
  adminId?: string;
  campaignId?: string;
  amount: number;
  description: string;
  idempotencyKey: string;
}) {
  if (input.amount <= 0) return null;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.walletTransaction.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) return existing;

    const business = await tx.business.findUnique({
      where: { id: input.businessId },
    });
    if (!business) throw new AppError('Business not found', 404);

    const before = Number(business.walletBalance);
    const minBalance = Number(business.minimumWalletBalance);
    if (before < input.amount) {
      throw new AppError(
        `Insufficient wallet balance. Required ${input.amount.toFixed(2)} ${business.currency}, available ${before.toFixed(2)} ${business.currency}.`,
        400,
        'INSUFFICIENT_WALLET_BALANCE',
      );
    }

    const after = Math.round((before - input.amount) * 10000) / 10000;
    if (after < 0) {
      throw new AppError('Insufficient wallet balance', 400, 'INSUFFICIENT_WALLET_BALANCE');
    }

    const updated = await tx.business.updateMany({
      where: {
        id: input.businessId,
        walletBalance: { gte: new Prisma.Decimal(input.amount) },
      },
      data: { walletBalance: new Prisma.Decimal(after) },
    });

    if (updated.count === 0) {
      throw new AppError(
        'Concurrent balance modification detected; insufficient wallet balance.',
        409,
        'INSUFFICIENT_WALLET_BALANCE',
      );
    }

    return tx.walletTransaction.create({
      data: {
        businessId: input.businessId,
        adminId: input.adminId || null,
        campaignId: input.campaignId || null,
        type: WalletTransactionType.DEBIT,
        amount: new Prisma.Decimal(input.amount),
        balanceBefore: new Prisma.Decimal(before),
        balanceAfter: new Prisma.Decimal(after),
        description: input.description,
        idempotencyKey: input.idempotencyKey,
        referenceNo: minBalance > after ? 'LOW_BALANCE_WARNING' : null,
      },
    });
  });
}

export async function createInvoice(input: {
  businessId: string;
  campaignId?: string;
  clientName: string;
  clientGstin?: string;
  clientEmail?: string;
  gstRate: number;
  lineItems: Array<{ description: string; quantity: number; unitPrice: number }>;
  notes?: string;
  status?: InvoiceStatus;
}) {
  const subtotal = input.lineItems.reduce(
    (sum, item) => sum + Number(item.quantity) * Number(item.unitPrice),
    0,
  );
  const roundedSubtotal = Math.round(subtotal * 100) / 100;
  const gstAmount = Math.round(((roundedSubtotal * input.gstRate) / 100) * 100) / 100;
  const totalAmount = Math.round((roundedSubtotal + gstAmount) * 100) / 100;

  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = Math.floor(1000 + Math.random() * 9000);
  const invoiceNumber = `NRX-${datePart}-${randPart}`;

  return prisma.invoice.create({
    data: {
      businessId: input.businessId,
      campaignId: input.campaignId || null,
      invoiceNumber,
      clientName: input.clientName,
      clientGstin: input.clientGstin || null,
      clientEmail: input.clientEmail || null,
      subtotal: new Prisma.Decimal(roundedSubtotal),
      gstRate: new Prisma.Decimal(input.gstRate),
      gstAmount: new Prisma.Decimal(gstAmount),
      totalAmount: new Prisma.Decimal(totalAmount),
      status: input.status || InvoiceStatus.ISSUED,
      lineItemsJson: input.lineItems as unknown as Prisma.InputJsonValue,
      notes: input.notes || null,
      dueAt: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
    },
  });
}

