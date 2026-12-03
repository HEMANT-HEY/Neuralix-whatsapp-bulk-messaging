import { Router } from 'express';
import { WhatsAppAccountStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { logAudit } from '../services/auditService';
import {
  exchangeEmbeddedSignupCode,
  subscribeMetaWebhooks,
  toSafeWhatsAppView,
  upsertWhatsAppAccount,
  verifyWhatsAppConnection,
} from '../services/whatsappService';
import { env } from '../config/env';

const router = Router();
router.use(requireAuth);

const accountSchema = z.object({
  metaBusinessAccountId: z.string().trim().min(3, 'Meta Business Account ID is required'),
  wabaId: z.string().trim().min(3, 'WhatsApp Business Account ID is required'),
  phoneNumberId: z.string().trim().min(3, 'Phone Number ID is required'),
  accessToken: z.string().trim().optional(),
  webhookVerifyToken: z.string().trim().optional(),
  appId: z.string().trim().optional(),
  appSecret: z.string().trim().optional(),
  sandboxMode: z.boolean().optional(),
  embeddedSignupEnabled: z.boolean().optional(),
  embeddedSignupConfigId: z.string().trim().optional(),
});

router.get('/account', async (req, res, next) => {
  try {
    const account = await prisma.whatsAppAccount.findFirst({
      where: { businessId: req.auth!.businessId },
      orderBy: { updatedAt: 'desc' },
    });

    if (!account) {
      res.json({
        account: null,
        webhookCallbackUrl: `${env.BACKEND_PUBLIC_URL.replace(/\/$/, '')}/api/webhooks/meta`,
      });
      return;
    }

    res.json({ account: toSafeWhatsAppView(account) });
  } catch (err) {
    next(err);
  }
});

router.put('/account', async (req, res, next) => {
  try {
    const parsed = accountSchema.parse(req.body);
    const saved = await upsertWhatsAppAccount({
      businessId: req.auth!.businessId,
      ...parsed,
    });

    await logAudit({
      businessId: req.auth!.businessId,
      adminId: req.auth!.adminId,
      action: 'WHATSAPP_ACCOUNT_UPDATED',
      entityType: 'WhatsAppAccount',
      entityId: saved.id,
      metadata: {
        wabaId: saved.wabaId,
        phoneNumberId: saved.phoneNumberId,
        sandboxMode: saved.sandboxMode,
      },
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.json({ account: toSafeWhatsAppView(saved) });
  } catch (err) {
    next(err);
  }
});

router.post('/verify', async (req, res, next) => {
  try {
    const existing = await prisma.whatsAppAccount.findFirst({
      where: { businessId: req.auth!.businessId },
      orderBy: { updatedAt: 'desc' },
    });
    if (!existing) {
      res.status(404).json({ error: 'Save your WhatsApp Business API credentials first.' });
      return;
    }

    const verified = await verifyWhatsAppConnection(existing.id);

    await logAudit({
      businessId: req.auth!.businessId,
      adminId: req.auth!.adminId,
      action: 'WHATSAPP_CONNECTION_VERIFIED',
      entityType: 'WhatsAppAccount',
      entityId: verified.id,
      metadata: { status: verified.status, lastError: verified.lastError },
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.json({ account: toSafeWhatsAppView(verified) });
  } catch (err) {
    next(err);
  }
});

router.post('/subscribe-webhooks', async (req, res, next) => {
  try {
    const existing = await prisma.whatsAppAccount.findFirst({
      where: { businessId: req.auth!.businessId },
      orderBy: { updatedAt: 'desc' },
    });
    if (!existing) {
      res.status(404).json({ error: 'WhatsApp account not configured' });
      return;
    }

    const updated = await subscribeMetaWebhooks(existing.id);
    res.json({ account: toSafeWhatsAppView(updated) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/disconnect', async (req, res, next) => {
  try {
    const existing = await prisma.whatsAppAccount.findFirst({
      where: { businessId: req.auth!.businessId },
      orderBy: { updatedAt: 'desc' },
    });
    if (!existing) {
      res.status(404).json({ error: 'No WhatsApp account connected' });
      return;
    }

    const updated = await prisma.whatsAppAccount.update({
      where: { id: existing.id },
      data: {
        encryptedAccessToken: null,
        tokenIv: null,
        tokenAuthTag: null,
        status: WhatsAppAccountStatus.DISCONNECTED,
        webhookSubscribed: false,
        lastError: null,
      },
    });

    await logAudit({
      businessId: req.auth!.businessId,
      adminId: req.auth!.adminId,
      action: 'WHATSAPP_ACCOUNT_DISCONNECTED',
      entityType: 'WhatsAppAccount',
      entityId: updated.id,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.json({ account: toSafeWhatsAppView(updated) });
  } catch (err) {
    next(err);
  }
});

router.get('/embedded-signup-config', async (req, res, next) => {
  try {
    const account = await prisma.whatsAppAccount.findFirst({
      where: { businessId: req.auth!.businessId },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({
      ready: Boolean(account?.appId && account?.embeddedSignupConfigId),
      appId: account?.appId || env.META_APP_ID || null,
      configId: account?.embeddedSignupConfigId || null,
      graphApiVersion: env.META_GRAPH_API_VERSION,
      notes:
        'Each client business workspace stores its own encrypted WABA credentials and supports Meta Embedded Signup OAuth code exchange.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/embedded-signup/exchange', async (req, res) => {
  try {
    const schema = z.object({
      code: z.string().trim().min(5),
      wabaId: z.string().trim().min(3),
      phoneNumberId: z.string().trim().min(3),
      metaBusinessAccountId: z.string().trim().optional(),
      appId: z.string().trim().optional(),
      appSecret: z.string().trim().optional(),
    });
    const parsed = schema.parse(req.body);

    const verified = await exchangeEmbeddedSignupCode({
      businessId: req.auth!.businessId,
      ...parsed,
    });

    await logAudit({
      businessId: req.auth!.businessId,
      adminId: req.auth!.adminId,
      action: 'WHATSAPP_EMBEDDED_SIGNUP_CONNECTED',
      entityType: 'WhatsAppAccount',
      entityId: verified.id,
      metadata: { wabaId: verified.wabaId, phoneNumberId: verified.phoneNumberId },
      ipAddress: req.ip,
    });

    res.json({ account: toSafeWhatsAppView(verified) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export default router;

