import { Router } from 'express';
import {
  CampaignStatus,
  MessageCategory,
  MessageStatus,
  OptInStatus,
  Prisma,
  RecipientEligibility,
  TemplateStatus,
  WhatsAppAccountStatus,
} from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { calculateCampaignCost, recomputeCampaignActuals } from '../services/pricingService';
import { enqueueCampaignMessages } from '../services/campaignQueue';
import { debitWalletAtomic } from '../services/walletService';
import { logAudit } from '../services/auditService';
import { emitCampaignEvent } from '../lib/socket';
import { isRedisAvailable } from '../lib/redis';

const router = Router();
router.use(requireAuth);

const createCampaignSchema = z.object({
  name: z.string().trim().min(2, 'Campaign name is required'),
  description: z.string().trim().optional(),
  category: z.nativeEnum(MessageCategory),
  templateId: z.string().min(1, 'Message template is required'),
  templateVariables: z.array(z.string()).default([]),
  headerMediaUrl: z.string().url().optional().or(z.literal('')),
  headerMediaType: z.string().optional(),
  audienceMode: z.enum(['ALL', 'TAGS', 'SELECTED']),
  tagNames: z.array(z.string()).optional(),
  contactIds: z.array(z.string()).optional(),
  excludeUnsubscribed: z.boolean().default(true),
  scheduledAt: z.string().datetime().optional().nullable(),
});

router.get('/', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const campaigns = await prisma.campaign.findMany({
      where: {
        businessId: req.auth!.businessId,
        ...(status && Object.values(CampaignStatus).includes(status as CampaignStatus)
          ? { status: status as CampaignStatus }
          : {}),
        ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
      },
      include: {
        template: { select: { id: true, name: true, status: true, language: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ campaigns });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = createCampaignSchema.parse(req.body);
    const businessId = req.auth!.businessId;

    const template = await prisma.messageTemplate.findFirst({
      where: { id: parsed.templateId, businessId },
    });
    if (!template) {
      res.status(404).json({ error: 'Selected template not found' });
      return;
    }

    const whatsappAccount = await prisma.whatsAppAccount.findFirst({
      where: { businessId },
      orderBy: { updatedAt: 'desc' },
    });

    let contactWhere: Prisma.ContactWhereInput = { businessId };
    if (parsed.audienceMode === 'TAGS' && parsed.tagNames && parsed.tagNames.length > 0) {
      contactWhere = {
        businessId,
        tags: { some: { tag: { name: { in: parsed.tagNames } } } },
      };
    } else if (
      parsed.audienceMode === 'SELECTED' &&
      parsed.contactIds &&
      parsed.contactIds.length > 0
    ) {
      contactWhere = {
        businessId,
        id: { in: parsed.contactIds },
      };
    }

    const rawContacts = await prisma.contact.findMany({
      where: contactWhere,
      select: {
        id: true,
        fullName: true,
        phoneE164: true,
        optInStatus: true,
        isValid: true,
      },
    });

    const eligibleContacts = rawContacts.filter((c) => {
      if (!c.isValid) return false;
      if (parsed.excludeUnsubscribed && c.optInStatus !== OptInStatus.OPTED_IN) return false;
      return true;
    });

    const excludedOptOutCount = rawContacts.length - eligibleContacts.length;
    const cost = await calculateCampaignCost({
      businessId,
      category: parsed.category,
      recipientsCount: eligibleContacts.length,
    });

    const scheduledDate = parsed.scheduledAt ? new Date(parsed.scheduledAt) : null;
    const initialStatus =
      scheduledDate && scheduledDate > new Date() ? CampaignStatus.SCHEDULED : CampaignStatus.DRAFT;

    const campaign = await prisma.$transaction(async (tx) => {
      const created = await tx.campaign.create({
        data: {
          businessId,
          whatsappAccountId: whatsappAccount?.id ?? null,
          createdByAdminId: req.auth!.adminId,
          templateId: template.id,
          name: parsed.name,
          description: parsed.description || null,
          category: parsed.category,
          templateName: template.name,
          templateLanguage: template.language,
          templateVariablesJson: parsed.templateVariables as Prisma.InputJsonValue,
          headerMediaUrl: parsed.headerMediaUrl || null,
          headerMediaType: parsed.headerMediaType || null,
          audienceFilterJson: {
            audienceMode: parsed.audienceMode,
            tagNames: parsed.tagNames || [],
            excludeUnsubscribed: parsed.excludeUnsubscribed,
          } as Prisma.InputJsonValue,
          status: initialStatus,
          scheduledAt: scheduledDate,
          totalRecipients: rawContacts.length,
          eligibleRecipients: eligibleContacts.length,
          excludedOptOutCount,
          estimatedMetaCost: new Prisma.Decimal(cost.metaEstimatedCost),
          estimatedProviderCost: new Prisma.Decimal(cost.providerEstimatedCost),
          estimatedPlatformFee: new Prisma.Decimal(cost.platformEstimatedFee),
          estimatedGst: new Prisma.Decimal(cost.gstAmount),
          estimatedTotalCost: new Prisma.Decimal(cost.totalEstimatedCost),
          isSandbox: whatsappAccount ? whatsappAccount.sandboxMode : true,
        },
      });

      if (rawContacts.length > 0) {
        await tx.campaignRecipient.createMany({
          data: rawContacts.map((c) => {
            const isOptedIn = c.optInStatus === OptInStatus.OPTED_IN;
            let eligibility: RecipientEligibility = RecipientEligibility.ELIGIBLE;
            if (!c.isValid) eligibility = RecipientEligibility.EXCLUDED_INVALID;
            else if (parsed.excludeUnsubscribed && !isOptedIn) {
              eligibility = RecipientEligibility.EXCLUDED_OPT_OUT;
            }
            return {
              businessId,
              campaignId: created.id,
              contactId: c.id,
              phoneE164: c.phoneE164,
              customerName: c.fullName,
              templateVariablesJson: parsed.templateVariables as Prisma.InputJsonValue,
              optInVerified: isOptedIn,
              eligibilityStatus: eligibility,
            };
          }),
          skipDuplicates: true,
        });
      }

      return created;
    });

    await logAudit({
      businessId,
      adminId: req.auth!.adminId,
      action: 'CAMPAIGN_CREATED',
      entityType: 'Campaign',
      entityId: campaign.id,
      metadata: {
        name: campaign.name,
        eligibleRecipients: campaign.eligibleRecipients,
        estimatedTotalCost: Number(campaign.estimatedTotalCost),
      },
      ipAddress: req.ip,
    });

    res.status(201).json({ campaign, costBreakdown: cost });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const campaign = await prisma.campaign.findFirst({
      where: { id: req.params.id, businessId: req.auth!.businessId },
      include: {
        template: true,
        whatsappAccount: {
          select: {
            id: true,
            status: true,
            displayPhoneNumber: true,
            verifiedName: true,
            sandboxMode: true,
            messagingLimitTier: true,
          },
        },
        recipients: {
          take: 200,
          orderBy: { createdAt: 'asc' },
        },
        messages: {
          take: 200,
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!campaign) {
      res.status(404).json({ error: 'Campaign not found' });
      return;
    }

    res.json({ campaign });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/launch', async (req, res, next) => {
  try {
    const businessId = req.auth!.businessId;
    const campaign = await prisma.campaign.findFirst({
      where: { id: req.params.id, businessId },
      include: {
        template: true,
        whatsappAccount: true,
        recipients: {
          where: { eligibilityStatus: RecipientEligibility.ELIGIBLE, optInVerified: true },
        },
      },
    });

    if (!campaign) {
      res.status(404).json({ error: 'Campaign not found' });
      return;
    }

    if (
      campaign.status !== CampaignStatus.DRAFT &&
      campaign.status !== CampaignStatus.SCHEDULED
    ) {
      res.status(400).json({ error: `Campaign cannot be launched from status ${campaign.status}` });
      return;
    }

    if (campaign.recipients.length === 0) {
      res.status(400).json({
        error: 'No opted-in eligible recipients found for this campaign.',
      });
      return;
    }

    if (!campaign.template || campaign.template.status !== TemplateStatus.APPROVED) {
      res.status(400).json({
        error:
          'Only Meta-approved message templates can be dispatched. Sync your approved templates from Meta first.',
      });
      return;
    }

    if (
      !campaign.whatsappAccount ||
      campaign.whatsappAccount.sandboxMode ||
      campaign.whatsappAccount.status !== WhatsAppAccountStatus.CONNECTED
    ) {
      res.status(400).json({
        error:
          'Actual WhatsApp sending is disabled until official Meta WhatsApp Cloud API credentials are connected and Sandbox Mode is turned off.',
        code: 'WHATSAPP_NOT_CONNECTED',
      });
      return;
    }

    if (!isRedisAvailable()) {
      res.status(503).json({
        error:
          'Background job queue (Redis) is currently unavailable. Start Redis to queue and process live campaigns.',
      });
      return;
    }

    const estimatedTotal = Number(campaign.estimatedTotalCost);
    if (estimatedTotal > 0) {
      await debitWalletAtomic({
        businessId,
        adminId: req.auth!.adminId,
        campaignId: campaign.id,
        amount: estimatedTotal,
        description: `Campaign reserve for "${campaign.name}" (${campaign.recipients.length} recipients)`,
        idempotencyKey: `campaign_launch_${campaign.id}`,
      });
    }

    const perMessageEstimate =
      campaign.recipients.length > 0 ? estimatedTotal / campaign.recipients.length : 0;

    await prisma.$transaction(async (tx) => {
      await tx.message.createMany({
        data: campaign.recipients.map((r) => ({
          businessId,
          campaignId: campaign.id,
          campaignRecipientId: r.id,
          contactId: r.contactId,
          whatsappAccountId: campaign.whatsappAccountId,
          templateName: campaign.templateName,
          customerName: r.customerName,
          phoneE164: r.phoneE164,
          idempotencyKey: `cmp_${campaign.id}_cnt_${r.contactId}`,
          status: MessageStatus.QUEUED,
          estimatedCost: new Prisma.Decimal(perMessageEstimate.toFixed(4)),
          pricingCategory: campaign.category,
        })),
        skipDuplicates: true,
      });

      await tx.campaign.update({
        where: { id: campaign.id },
        data: {
          status: CampaignStatus.QUEUED,
          queuedCount: campaign.recipients.length,
          startedAt: new Date(),
        },
      });
    });

    const queuedCount = await enqueueCampaignMessages(campaign.id);

    await logAudit({
      businessId,
      adminId: req.auth!.adminId,
      action: 'CAMPAIGN_LAUNCHED',
      entityType: 'Campaign',
      entityId: campaign.id,
      metadata: { queuedCount },
      ipAddress: req.ip,
    });

    emitCampaignEvent(businessId, campaign.id, 'campaign:progress', {
      campaignId: campaign.id,
      status: CampaignStatus.QUEUED,
      queuedCount,
    });

    res.json({ success: true, queuedCount, status: CampaignStatus.QUEUED });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/pause', async (req, res, next) => {
  try {
    const campaign = await prisma.campaign.findFirst({
      where: { id: req.params.id, businessId: req.auth!.businessId },
    });
    if (!campaign) {
      res.status(404).json({ error: 'Campaign not found' });
      return;
    }
    const updated = await prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: CampaignStatus.PAUSED },
    });
    emitCampaignEvent(req.auth!.businessId, campaign.id, 'campaign:progress', {
      campaignId: campaign.id,
      status: updated.status,
    });
    res.json({ campaign: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/resume', async (req, res, next) => {
  try {
    const campaign = await prisma.campaign.findFirst({
      where: { id: req.params.id, businessId: req.auth!.businessId },
    });
    if (!campaign) {
      res.status(404).json({ error: 'Campaign not found' });
      return;
    }
    const updated = await prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: CampaignStatus.PROCESSING },
    });
    emitCampaignEvent(req.auth!.businessId, campaign.id, 'campaign:progress', {
      campaignId: campaign.id,
      status: updated.status,
    });
    res.json({ campaign: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', async (req, res, next) => {
  try {
    const campaign = await prisma.campaign.findFirst({
      where: { id: req.params.id, businessId: req.auth!.businessId },
    });
    if (!campaign) {
      res.status(404).json({ error: 'Campaign not found' });
      return;
    }
    const updated = await prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: CampaignStatus.CANCELLED, completedAt: new Date() },
    });
    await recomputeCampaignActuals(campaign.id);
    emitCampaignEvent(req.auth!.businessId, campaign.id, 'campaign:progress', {
      campaignId: campaign.id,
      status: updated.status,
    });
    res.json({ campaign: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/retry-failed', async (req, res, next) => {
  try {
    const campaign = await prisma.campaign.findFirst({
      where: { id: req.params.id, businessId: req.auth!.businessId },
    });
    if (!campaign) {
      res.status(404).json({ error: 'Campaign not found' });
      return;
    }

    if (!isRedisAvailable()) {
      res.status(503).json({ error: 'Redis queue is unavailable for retrying messages.' });
      return;
    }

    const updatedMsgs = await prisma.message.updateMany({
      where: { campaignId: campaign.id, status: MessageStatus.FAILED },
      data: { status: MessageStatus.QUEUED, errorReason: null, failedAt: null },
    });

    if (updatedMsgs.count > 0) {
      await prisma.campaign.update({
        where: { id: campaign.id },
        data: { status: CampaignStatus.QUEUED },
      });
      await enqueueCampaignMessages(campaign.id);
    }

    res.json({ retriedCount: updatedMsgs.count });
  } catch (err) {
    next(err);
  }
});

export default router;

