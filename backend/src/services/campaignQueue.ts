import { Queue, Worker, Job } from 'bullmq';
import { CampaignStatus, MessageStatus, OptInStatus } from '@prisma/client';
import { getRedisConnection, isRedisAvailable } from '../lib/redis';
import { prisma } from '../lib/prisma';
import { emitCampaignEvent } from '../lib/socket';
import { sendMetaTemplateMessage } from './whatsappService';
import { recomputeCampaignActuals } from './pricingService';

const QUEUE_NAME = 'neuralix-campaign-dispatch';

export interface MessageJobPayload {
  messageId: string;
  campaignId: string;
  businessId: string;
}

let dispatchQueue: Queue<MessageJobPayload> | null = null;
let dispatchWorker: Worker<MessageJobPayload> | null = null;
let schedulerInterval: NodeJS.Timeout | null = null;

export function getDispatchQueue(): Queue<MessageJobPayload> | null {
  if (!isRedisAvailable()) return null;
  if (!dispatchQueue) {
    dispatchQueue = new Queue<MessageJobPayload>(QUEUE_NAME, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 3000,
        },
        removeOnComplete: 500,
        removeOnFail: 1000,
      },
    });
  }
  return dispatchQueue;
}

async function processMessageJob(job: Job<MessageJobPayload>): Promise<void> {
  const { messageId, campaignId, businessId } = job.data;

  const message = await prisma.message.findUnique({
    where: { id: messageId },
    include: {
      campaign: true,
      contact: true,
      campaignRecipient: true,
    },
  });

  if (!message || !message.campaign) return;

  const { campaign, contact } = message;

  if (campaign.status === CampaignStatus.CANCELLED) {
    await prisma.message.update({
      where: { id: message.id },
      data: {
        status: MessageStatus.FAILED,
        errorReason: 'Campaign was cancelled prior to dispatch',
        failedAt: new Date(),
      },
    });
    return;
  }

  if (campaign.status === CampaignStatus.PAUSED) {
    // Re-delay cleanly when paused
    await job.moveToDelayed(Date.now() + 15000, job.token);
    return;
  }

  // Prevent duplicate sends
  if (message.metaMessageId || message.status !== MessageStatus.QUEUED) {
    return;
  }

  // Enforce marketing/promotional opt-in compliance right before send
  if (contact.optInStatus !== OptInStatus.OPTED_IN) {
    await prisma.message.update({
      where: { id: message.id },
      data: {
        status: MessageStatus.FAILED,
        errorCode: 'CONSENT_REQUIRED',
        errorReason: 'Recipient has not opted in to WhatsApp messaging',
        failedAt: new Date(),
      },
    });
    await checkAndFinalizeCampaign(campaignId, businessId);
    return;
  }

  if (!campaign.whatsappAccountId) {
    await prisma.message.update({
      where: { id: message.id },
      data: {
        status: MessageStatus.FAILED,
        errorCode: 'NO_WABA_CONFIGURED',
        errorReason: 'No WhatsApp Business account linked to campaign',
        failedAt: new Date(),
      },
    });
    await checkAndFinalizeCampaign(campaignId, businessId);
    return;
  }

  if (campaign.status === CampaignStatus.QUEUED) {
    await prisma.campaign.update({
      where: { id: campaignId },
      data: { status: CampaignStatus.PROCESSING, startedAt: campaign.startedAt ?? new Date() },
    });
  }

  const varsRaw =
    (message.campaignRecipient?.templateVariablesJson as string[] | null) ??
    (campaign.templateVariablesJson as string[] | null) ??
    [];
  const bodyParameters = Array.isArray(varsRaw) ? varsRaw.map((v) => String(v)) : [];

  try {
    const result = await sendMetaTemplateMessage({
      accountId: campaign.whatsappAccountId,
      toPhoneE164: message.phoneE164,
      templateName: campaign.templateName,
      languageCode: campaign.templateLanguage,
      bodyParameters,
      headerMediaUrl: campaign.headerMediaUrl,
      headerMediaType: campaign.headerMediaType,
    });

    const now = new Date();
    const updated = await prisma.message.update({
      where: { id: message.id },
      data: {
        metaMessageId: result.metaMessageId,
        status: MessageStatus.SENT,
        sentAt: now,
        retryCount: job.attemptsMade,
      },
    });

    await prisma.messageStatusEvent.create({
      data: {
        businessId,
        messageId: message.id,
        metaMessageId: result.metaMessageId,
        status: MessageStatus.SENT,
        timestampUtc: now,
      },
    });

    await recomputeCampaignActuals(campaignId);
    emitCampaignEvent(businessId, campaignId, 'message:status', {
      messageId: updated.id,
      campaignId,
      status: updated.status,
      metaMessageId: updated.metaMessageId,
    });
  } catch (err) {
    const errMsg = (err as Error).message || 'Meta API dispatch failed';
    const isFinalAttempt = job.attemptsMade + 1 >= (job.opts.attempts || 3);

    await prisma.message.update({
      where: { id: message.id },
      data: {
        retryCount: job.attemptsMade + 1,
        ...(isFinalAttempt
          ? {
              status: MessageStatus.FAILED,
              errorReason: errMsg,
              failedAt: new Date(),
            }
          : {}),
      },
    });

    if (!isFinalAttempt) {
      throw err;
    }

    await recomputeCampaignActuals(campaignId);
    emitCampaignEvent(businessId, campaignId, 'message:status', {
      messageId: message.id,
      campaignId,
      status: MessageStatus.FAILED,
      errorReason: errMsg,
    });
  }

  await checkAndFinalizeCampaign(campaignId, businessId);
}

async function checkAndFinalizeCampaign(campaignId: string, businessId: string): Promise<void> {
  const remainingQueued = await prisma.message.count({
    where: { campaignId, status: MessageStatus.QUEUED },
  });

  if (remainingQueued === 0) {
    const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
    if (
      campaign &&
      (campaign.status === CampaignStatus.PROCESSING || campaign.status === CampaignStatus.QUEUED)
    ) {
      const nextStatus =
        campaign.sentCount === 0 && campaign.failedCount > 0
          ? CampaignStatus.FAILED
          : CampaignStatus.COMPLETED;

      const updated = await prisma.campaign.update({
        where: { id: campaignId },
        data: {
          status: nextStatus,
          completedAt: new Date(),
        },
      });
      await recomputeCampaignActuals(campaignId);
      emitCampaignEvent(businessId, campaignId, 'campaign:progress', {
        campaignId,
        status: updated.status,
      });
    }
  }
}

export async function enqueueCampaignMessages(campaignId: string): Promise<number> {
  const queue = getDispatchQueue();
  if (!queue) {
    throw new Error('Redis queue is unavailable. Start Redis before launching campaign jobs.');
  }

  const queuedMessages = await prisma.message.findMany({
    where: { campaignId, status: MessageStatus.QUEUED },
    select: { id: true, campaignId: true, businessId: true },
  });

  if (queuedMessages.length === 0) return 0;

  const settings = await prisma.systemSetting.findUnique({
    where: { businessId: queuedMessages[0].businessId },
  });
  const retryAttempts = settings?.retryAttempts ?? 3;

  await queue.addBulk(
    queuedMessages.map((m) => ({
      name: 'send-whatsapp-template',
      data: {
        messageId: m.id,
        campaignId: m.campaignId,
        businessId: m.businessId,
      },
      opts: {
        jobId: `msg_${m.id}`,
        attempts: retryAttempts,
        backoff: { type: 'exponential', delay: 3000 },
      },
    })),
  );

  return queuedMessages.length;
}

export function startCampaignWorker(): void {
  if (!isRedisAvailable()) {
    console.warn('[CampaignWorker] Redis unavailable; BullMQ worker not started.');
    return;
  }

  if (!dispatchWorker) {
    dispatchWorker = new Worker<MessageJobPayload>(QUEUE_NAME, processMessageJob, {
      connection: getRedisConnection(),
      concurrency: 5,
      limiter: {
        max: 20,
        duration: 1000,
      },
    });

    dispatchWorker.on('failed', (job, err) => {
      console.error(`[CampaignWorker] Job ${job?.id} failed:`, err.message);
    });
  }

  if (!schedulerInterval) {
    schedulerInterval = setInterval(async () => {
      try {
        const dueCampaigns = await prisma.campaign.findMany({
          where: {
            status: CampaignStatus.SCHEDULED,
            scheduledAt: { lte: new Date() },
          },
          select: { id: true, businessId: true },
        });

        for (const camp of dueCampaigns) {
          await prisma.campaign.update({
            where: { id: camp.id },
            data: { status: CampaignStatus.QUEUED, startedAt: new Date() },
          });
          await enqueueCampaignMessages(camp.id);
          emitCampaignEvent(camp.businessId, camp.id, 'campaign:progress', {
            campaignId: camp.id,
            status: CampaignStatus.QUEUED,
          });
        }
      } catch (err) {
        console.error('[CampaignScheduler] Error checking scheduled campaigns:', (err as Error).message);
      }
    }, 30000);
  }
}

export async function stopCampaignWorker(): Promise<void> {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
  }
  if (dispatchWorker) {
    await dispatchWorker.close();
    dispatchWorker = null;
  }
  if (dispatchQueue) {
    await dispatchQueue.close();
    dispatchQueue = null;
  }
}

