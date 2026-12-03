import { Router } from 'express';
import { AdminRole, MessageCategory } from '@prisma/client';
import argon2 from 'argon2';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole, setSessionCookie, signSessionToken } from '../middleware/auth';
import { logAudit } from '../services/auditService';

const router = Router();
router.use(requireAuth, requireRole(AdminRole.SUPER_ADMIN));

const createClientSchema = z.object({
  name: z.string().trim().min(2, 'Client business name is required'),
  legalName: z.string().trim().optional(),
  gstin: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  country: z.string().trim().default('India'),
  fixedCampaignFee: z.coerce.number().min(0).default(149),
});

const createClientUserSchema = z.object({
  fullName: z.string().trim().min(2),
  mobile: z.string().trim().min(8),
  email: z.string().trim().email().optional().or(z.literal('')),
  password: z
    .string()
    .min(8)
    .regex(/[A-Z]/, 'Password requires an uppercase letter')
    .regex(/[0-9]/, 'Password requires a number'),
  role: z.enum(['ADMIN', 'MANAGER', 'OPERATOR']).default('ADMIN'),
});

router.get('/', async (_req, res, next) => {
  try {
    const businesses = await prisma.business.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        whatsappAccounts: {
          orderBy: { updatedAt: 'desc' },
          take: 1,
          select: {
            id: true,
            wabaId: true,
            phoneNumberId: true,
            displayPhoneNumber: true,
            verifiedName: true,
            status: true,
            sandboxMode: true,
            messagingLimitTier: true,
            qualityRating: true,
          },
        },
        _count: {
          select: {
            contacts: true,
            campaigns: true,
            messageTemplates: true,
            admins: true,
          },
        },
      },
    });

    res.json({
      clients: businesses.map((b) => ({
        id: b.id,
        name: b.name,
        legalName: b.legalName,
        gstin: b.gstin,
        phone: b.phone,
        email: b.email,
        city: b.city,
        state: b.state,
        country: b.country,
        walletBalance: Number(b.walletBalance),
        currency: b.currency,
        createdAt: b.createdAt,
        whatsappAccount: b.whatsappAccounts[0] || null,
        counts: b._count,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = createClientSchema.parse(req.body);
    const now = new Date();

    const created = await prisma.$transaction(async (tx) => {
      const biz = await tx.business.create({
        data: {
          name: parsed.name,
          legalName: parsed.legalName || parsed.name,
          gstin: parsed.gstin || null,
          phone: parsed.phone || null,
          email: parsed.email || null,
          city: parsed.city || null,
          state: parsed.state || null,
          country: parsed.country,
          currency: 'INR',
          walletBalance: 0,
          minimumWalletBalance: 500,
        },
      });

      await tx.systemSetting.create({
        data: {
          businessId: biz.id,
          gstPercentage: 18,
          platformMarkupPercentage: 0,
          fixedCampaignFee: parsed.fixedCampaignFee,
          minimumWalletBalance: 500,
          defaultCurrency: 'INR',
          campaignConcurrency: 5,
          messagesPerSecond: 20,
          retryAttempts: 3,
          maskPhoneNumbers: true,
          dataRetentionDays: 365,
          notificationEmail: parsed.email || null,
          fcmEnabled: false,
        },
      });

      const metaRates: Array<{ category: MessageCategory; unitPrice: number }> = [
        { category: MessageCategory.MARKETING, unitPrice: 0.8631 },
        { category: MessageCategory.UTILITY, unitPrice: 0.115 },
        { category: MessageCategory.AUTHENTICATION, unitPrice: 0.115 },
        { category: MessageCategory.SERVICE, unitPrice: 0.115 },
      ];

      await tx.pricingRate.createMany({
        data: metaRates.map((r) => ({
          businessId: biz.id,
          countryCode: 'IN',
          countryName: 'India',
          currency: 'INR',
          category: r.category,
          unitPrice: r.unitPrice,
          providerRate: 0,
          customerSellingPrice: 0,
          effectiveDate: now,
          sourceUrl: 'https://developers.facebook.com/docs/whatsapp/pricing',
          lastVerifiedAt: now,
          isActive: true,
        })),
      });

      return biz;
    });

    await logAudit({
      businessId: req.auth!.businessId,
      adminId: req.auth!.adminId,
      action: 'CLIENT_WORKSPACE_CREATED',
      entityType: 'Business',
      entityId: created.id,
      metadata: { clientName: created.name },
      ipAddress: req.ip,
    });

    res.status(201).json({ client: created });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/switch', async (req, res, next) => {
  try {
    const target = await prisma.business.findUnique({
      where: { id: req.params.id },
    });
    if (!target) {
      res.status(404).json({ error: 'Client workspace not found' });
      return;
    }

    const token = signSessionToken({
      adminId: req.auth!.adminId,
      businessId: target.id,
      username: req.auth!.username,
      role: req.auth!.role,
      mustChangePassword: req.auth!.mustChangePassword,
    });

    setSessionCookie(res, token);

    await logAudit({
      businessId: target.id,
      adminId: req.auth!.adminId,
      action: 'WORKSPACE_SWITCHED',
      entityType: 'Business',
      entityId: target.id,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      activeBusiness: {
        id: target.id,
        name: target.name,
        currency: target.currency,
        walletBalance: Number(target.walletBalance),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/users', async (req, res, next) => {
  try {
    const users = await prisma.admin.findMany({
      where: { businessId: req.params.id },
      select: {
        id: true,
        username: true,
        mobile: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/users', async (req, res, next) => {
  try {
    const parsed = createClientUserSchema.parse(req.body);
    const biz = await prisma.business.findUnique({ where: { id: req.params.id } });
    if (!biz) {
      res.status(404).json({ error: 'Client workspace not found' });
      return;
    }

    const existing = await prisma.admin.findFirst({
      where: { OR: [{ username: parsed.mobile }, { mobile: parsed.mobile }] },
    });
    if (existing) {
      res.status(409).json({ error: 'A user with this mobile number already exists.' });
      return;
    }

    const passwordHash = await argon2.hash(parsed.password, { type: argon2.argon2id });
    const user = await prisma.admin.create({
      data: {
        businessId: biz.id,
        username: parsed.mobile,
        mobile: parsed.mobile,
        email: parsed.email || null,
        fullName: parsed.fullName,
        passwordHash,
        role: parsed.role as AdminRole,
        mustChangePassword: true,
        isActive: true,
      },
      select: {
        id: true,
        username: true,
        mobile: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await logAudit({
      businessId: biz.id,
      adminId: req.auth!.adminId,
      action: 'CLIENT_USER_CREATED',
      entityType: 'Admin',
      entityId: user.id,
      metadata: { mobile: user.mobile, role: user.role },
      ipAddress: req.ip,
    });

    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
