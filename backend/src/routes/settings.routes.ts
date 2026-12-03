import { Router } from 'express';
import { ChargeType, MessageCategory, Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { logAudit } from '../services/auditService';

const router = Router();
router.use(requireAuth);

const rateUpsertSchema = z.object({
  countryCode: z.string().trim().min(2).max(5).default('IN'),
  countryName: z.string().trim().min(2).default('India'),
  currency: z.string().trim().min(3).max(5).default('INR'),
  category: z.nativeEnum(MessageCategory),
  unitPrice: z.coerce.number().min(0),
  providerRate: z.coerce.number().min(0).default(0),
  customerSellingPrice: z.coerce.number().min(0).default(0),
  effectiveDate: z.string().min(1),
  sourceUrl: z.string().url().optional().or(z.literal('')),
  lastVerifiedAt: z.string().optional(),
  isActive: z.boolean().default(true),
});

const providerChargeSchema = z.object({
  name: z.string().trim().min(2),
  chargeType: z.nativeEnum(ChargeType),
  amount: z.coerce.number().min(0),
  currency: z.string().default('INR'),
  description: z.string().optional(),
});

const systemSettingsSchema = z.object({
  gstPercentage: z.coerce.number().min(0).max(100),
  platformMarkupPercentage: z.coerce.number().min(0).max(500),
  fixedCampaignFee: z.coerce.number().min(0),
  minimumWalletBalance: z.coerce.number().min(0),
  defaultCurrency: z.string().trim().min(3).max(5).default('INR'),
  campaignConcurrency: z.coerce.number().int().min(1).max(50),
  messagesPerSecond: z.coerce.number().int().min(1).max(200),
  retryAttempts: z.coerce.number().int().min(0).max(10),
  maskPhoneNumbers: z.boolean(),
  dataRetentionDays: z.coerce.number().int().min(30).max(3650),
  notificationEmail: z.string().email().optional().or(z.literal('')),
  fcmEnabled: z.boolean(),
  privacyPolicyText: z.string().optional(),
  termsText: z.string().optional(),
});

const businessSchema = z.object({
  name: z.string().trim().min(2),
  legalName: z.string().trim().optional(),
  gstin: z.string().trim().optional(),
  address: z.string().trim().optional(),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  country: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  email: z.string().email().optional().or(z.literal('')),
  website: z.string().url().optional().or(z.literal('')),
});

router.get('/pricing', async (req, res, next) => {
  try {
    const businessId = req.auth!.businessId;
    const [rates, providerCharges, settings, campaigns] = await Promise.all([
      prisma.pricingRate.findMany({
        where: { businessId },
        orderBy: [{ countryCode: 'asc' }, { category: 'asc' }],
      }),
      prisma.providerCharge.findMany({
        where: { businessId },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.systemSetting.findUnique({ where: { businessId } }),
      prisma.campaign.findMany({
        where: { businessId },
        select: {
          actualMetaCost: true,
          actualProviderCost: true,
          customerBilledAmount: true,
          grossMargin: true,
        },
      }),
    ]);

    const financials = campaigns.reduce(
      (acc, c) => {
        acc.totalApiExpense += Number(c.actualMetaCost) + Number(c.actualProviderCost);
        acc.totalRevenue += Number(c.customerBilledAmount);
        acc.totalGrossMargin += Number(c.grossMargin);
        return acc;
      },
      { totalApiExpense: 0, totalRevenue: 0, totalGrossMargin: 0 },
    );

    res.json({
      rates: rates.map((r) => ({
        ...r,
        unitPrice: Number(r.unitPrice),
        providerRate: Number(r.providerRate),
        customerSellingPrice: Number(r.customerSellingPrice),
      })),
      providerCharges: providerCharges.map((p) => ({
        ...p,
        amount: Number(p.amount),
      })),
      settings: settings
        ? {
            ...settings,
            gstPercentage: Number(settings.gstPercentage),
            platformMarkupPercentage: Number(settings.platformMarkupPercentage),
            fixedCampaignFee: Number(settings.fixedCampaignFee),
            minimumWalletBalance: Number(settings.minimumWalletBalance),
          }
        : null,
      financials,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/pricing/rates', async (req, res, next) => {
  try {
    const parsed = rateUpsertSchema.parse(req.body);
    const businessId = req.auth!.businessId;
    const countryCode = parsed.countryCode.toUpperCase();

    const rate = await prisma.pricingRate.upsert({
      where: {
        businessId_countryCode_category: {
          businessId,
          countryCode,
          category: parsed.category,
        },
      },
      update: {
        countryName: parsed.countryName,
        currency: parsed.currency,
        unitPrice: new Prisma.Decimal(parsed.unitPrice),
        providerRate: new Prisma.Decimal(parsed.providerRate),
        customerSellingPrice: new Prisma.Decimal(parsed.customerSellingPrice),
        effectiveDate: new Date(parsed.effectiveDate),
        sourceUrl: parsed.sourceUrl || null,
        lastVerifiedAt: parsed.lastVerifiedAt ? new Date(parsed.lastVerifiedAt) : new Date(),
        isActive: parsed.isActive,
      },
      create: {
        businessId,
        countryCode,
        countryName: parsed.countryName,
        currency: parsed.currency,
        category: parsed.category,
        unitPrice: new Prisma.Decimal(parsed.unitPrice),
        providerRate: new Prisma.Decimal(parsed.providerRate),
        customerSellingPrice: new Prisma.Decimal(parsed.customerSellingPrice),
        effectiveDate: new Date(parsed.effectiveDate),
        sourceUrl: parsed.sourceUrl || null,
        lastVerifiedAt: parsed.lastVerifiedAt ? new Date(parsed.lastVerifiedAt) : new Date(),
        isActive: parsed.isActive,
      },
    });

    await logAudit({
      businessId,
      adminId: req.auth!.adminId,
      action: 'PRICING_RATE_UPDATED',
      entityType: 'PricingRate',
      entityId: rate.id,
      metadata: {
        category: parsed.category,
        unitPrice: parsed.unitPrice,
        customerSellingPrice: parsed.customerSellingPrice,
      },
      ipAddress: req.ip,
    });

    res.json({
      rate: {
        ...rate,
        unitPrice: Number(rate.unitPrice),
        providerRate: Number(rate.providerRate),
        customerSellingPrice: Number(rate.customerSellingPrice),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/pricing/provider-charges', async (req, res, next) => {
  try {
    const parsed = providerChargeSchema.parse(req.body);
    const created = await prisma.providerCharge.create({
      data: {
        businessId: req.auth!.businessId,
        name: parsed.name,
        chargeType: parsed.chargeType,
        amount: new Prisma.Decimal(parsed.amount),
        currency: parsed.currency,
        description: parsed.description || null,
      },
    });
    res.status(201).json({ charge: { ...created, amount: Number(created.amount) } });
  } catch (err) {
    next(err);
  }
});

router.delete('/pricing/provider-charges/:id', async (req, res, next) => {
  try {
    const existing = await prisma.providerCharge.findFirst({
      where: { id: req.params.id, businessId: req.auth!.businessId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Provider charge not found' });
      return;
    }
    await prisma.providerCharge.delete({ where: { id: existing.id } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/system', async (req, res, next) => {
  try {
    const businessId = req.auth!.businessId;
    const [settings, business, admin] = await Promise.all([
      prisma.systemSetting.findUnique({ where: { businessId } }),
      prisma.business.findUnique({ where: { id: businessId } }),
      prisma.admin.findUnique({
        where: { id: req.auth!.adminId },
        select: { id: true, fullName: true, email: true, mobile: true, username: true, role: true },
      }),
    ]);

    res.json({
      settings: settings
        ? {
            ...settings,
            gstPercentage: Number(settings.gstPercentage),
            platformMarkupPercentage: Number(settings.platformMarkupPercentage),
            fixedCampaignFee: Number(settings.fixedCampaignFee),
            minimumWalletBalance: Number(settings.minimumWalletBalance),
          }
        : null,
      business: business
        ? {
            ...business,
            walletBalance: Number(business.walletBalance),
            minimumWalletBalance: Number(business.minimumWalletBalance),
          }
        : null,
      admin,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/system', async (req, res, next) => {
  try {
    const parsed = systemSettingsSchema.parse(req.body);
    const businessId = req.auth!.businessId;

    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.systemSetting.upsert({
        where: { businessId },
        update: {
          gstPercentage: new Prisma.Decimal(parsed.gstPercentage),
          platformMarkupPercentage: new Prisma.Decimal(parsed.platformMarkupPercentage),
          fixedCampaignFee: new Prisma.Decimal(parsed.fixedCampaignFee),
          minimumWalletBalance: new Prisma.Decimal(parsed.minimumWalletBalance),
          defaultCurrency: parsed.defaultCurrency,
          campaignConcurrency: parsed.campaignConcurrency,
          messagesPerSecond: parsed.messagesPerSecond,
          retryAttempts: parsed.retryAttempts,
          maskPhoneNumbers: parsed.maskPhoneNumbers,
          dataRetentionDays: parsed.dataRetentionDays,
          notificationEmail: parsed.notificationEmail || null,
          fcmEnabled: parsed.fcmEnabled,
          ...(parsed.privacyPolicyText !== undefined
            ? { privacyPolicyText: parsed.privacyPolicyText }
            : {}),
          ...(parsed.termsText !== undefined ? { termsText: parsed.termsText } : {}),
        },
        create: {
          businessId,
          gstPercentage: new Prisma.Decimal(parsed.gstPercentage),
          platformMarkupPercentage: new Prisma.Decimal(parsed.platformMarkupPercentage),
          fixedCampaignFee: new Prisma.Decimal(parsed.fixedCampaignFee),
          minimumWalletBalance: new Prisma.Decimal(parsed.minimumWalletBalance),
          defaultCurrency: parsed.defaultCurrency,
          campaignConcurrency: parsed.campaignConcurrency,
          messagesPerSecond: parsed.messagesPerSecond,
          retryAttempts: parsed.retryAttempts,
          maskPhoneNumbers: parsed.maskPhoneNumbers,
          dataRetentionDays: parsed.dataRetentionDays,
          notificationEmail: parsed.notificationEmail || null,
          fcmEnabled: parsed.fcmEnabled,
          privacyPolicyText: parsed.privacyPolicyText || '',
          termsText: parsed.termsText || '',
        },
      });

      await tx.business.update({
        where: { id: businessId },
        data: { minimumWalletBalance: new Prisma.Decimal(parsed.minimumWalletBalance) },
      });

      return s;
    });

    await logAudit({
      businessId,
      adminId: req.auth!.adminId,
      action: 'SYSTEM_SETTINGS_UPDATED',
      entityType: 'SystemSetting',
      entityId: updated.id,
      ipAddress: req.ip,
    });

    res.json({
      settings: {
        ...updated,
        gstPercentage: Number(updated.gstPercentage),
        platformMarkupPercentage: Number(updated.platformMarkupPercentage),
        fixedCampaignFee: Number(updated.fixedCampaignFee),
        minimumWalletBalance: Number(updated.minimumWalletBalance),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.put('/business', async (req, res, next) => {
  try {
    const parsed = businessSchema.parse(req.body);
    const updated = await prisma.business.update({
      where: { id: req.auth!.businessId },
      data: {
        name: parsed.name,
        legalName: parsed.legalName || null,
        gstin: parsed.gstin || null,
        address: parsed.address || null,
        city: parsed.city || null,
        state: parsed.state || null,
        country: parsed.country || 'India',
        phone: parsed.phone || null,
        email: parsed.email || null,
        website: parsed.website || null,
      },
    });
    res.json({ business: updated });
  } catch (err) {
    next(err);
  }
});

router.put('/profile', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        fullName: z.string().trim().min(2),
        email: z.string().email().optional().or(z.literal('')),
        fcmToken: z.string().optional(),
      })
      .parse(req.body);

    const updated = await prisma.admin.update({
      where: { id: req.auth!.adminId },
      data: {
        fullName: parsed.fullName,
        email: parsed.email || null,
        ...(parsed.fcmToken !== undefined ? { fcmToken: parsed.fcmToken || null } : {}),
      },
      select: { id: true, fullName: true, email: true, mobile: true, username: true, role: true },
    });

    res.json({ admin: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', async (req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      where: { businessId: req.auth!.businessId },
      include: { admin: { select: { fullName: true, username: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

export default router;

