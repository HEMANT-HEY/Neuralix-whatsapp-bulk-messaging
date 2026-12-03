import { MessageStatus, OptInStatus, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { emitBusinessEvent, emitCampaignEvent } from '../lib/socket';
import { recomputeCampaignActuals } from './pricingService';

function mapMetaStatus(status?: string): MessageStatus | null {
  const lower = (status || '').toLowerCase();
  if (lower === 'sent') return MessageStatus.SENT;
  if (lower === 'delivered') return MessageStatus.DELIVERED;
  if (lower === 'read') return MessageStatus.READ;
  if (lower === 'failed') return MessageStatus.FAILED;
  return null;
}

const STATUS_RANK: Record<MessageStatus, number> = {
  QUEUED: 0,
  SENT: 1,
  DELIVERED: 2,
  READ: 3,
  FAILED: 4,
};

export async function processMetaWebhookPayload(
  payload: Record<string, unknown>,
  signatureValid: boolean,
): Promise<void> {
  const entries = Array.isArray(payload.entry) ? payload.entry : [];

  for (const entry of entries as Array<Record<string, unknown>>) {
    const changes = Array.isArray(entry.changes) ? entry.changes : [];
    for (const change of changes as Array<Record<string, unknown>>) {
      const value = (change.value || {}) as Record<string, unknown>;
      const metadata = (value.metadata || {}) as Record<string, unknown>;
      const phoneNumberId = metadata.phone_number_id ? String(metadata.phone_number_id) : undefined;

      const account = phoneNumberId
        ? await prisma.whatsAppAccount.findFirst({ where: { phoneNumberId } })
        : null;

      await prisma.webhookEvent.create({
        data: {
          businessId: account?.businessId ?? null,
          whatsappAccountId: account?.id ?? null,
          eventType: String(change.field || 'unknown'),
          signatureValid,
          payloadJson: payload as Prisma.InputJsonValue,
          processed: true,
          processedAt: new Date(),
        },
      });

      // 1. Handle delivery & read status callbacks
      const statuses = Array.isArray(value.statuses) ? value.statuses : [];
      for (const statusItem of statuses as Array<Record<string, unknown>>) {
        const metaMessageId = statusItem.id ? String(statusItem.id) : null;
        const mappedStatus = mapMetaStatus(statusItem.status ? String(statusItem.status) : undefined);
        if (!metaMessageId || !mappedStatus) continue;

        const message = await prisma.message.findUnique({
          where: { metaMessageId },
        });
        if (!message) continue;

        const tsSeconds = Number(statusItem.timestamp || 0);
        const eventDate = tsSeconds > 0 ? new Date(tsSeconds * 1000) : new Date();
        const pricing = (statusItem.pricing || {}) as Record<string, unknown>;
        const errors = Array.isArray(statusItem.errors)
          ? (statusItem.errors as Array<Record<string, unknown>>)
          : [];
        const firstErr = errors[0];

        await prisma.messageStatusEvent.create({
          data: {
            businessId: message.businessId,
            messageId: message.id,
            metaMessageId,
            status: mappedStatus,
            timestampUtc: eventDate,
            rawPayloadJson: statusItem as Prisma.InputJsonValue,
            errorCode: firstErr?.code ? String(firstErr.code) : null,
            errorMessage: firstErr?.title
              ? `${firstErr.title}${firstErr.message ? `: ${firstErr.message}` : ''}`
              : null,
            pricingBillable:
              typeof pricing.billable === 'boolean' ? pricing.billable : null,
            pricingModel: pricing.pricing_model ? String(pricing.pricing_model) : null,
            pricingCategory: pricing.category ? String(pricing.category) : null,
          },
        });

        const shouldAdvanceStatus =
          mappedStatus === MessageStatus.FAILED ||
          STATUS_RANK[mappedStatus] >= STATUS_RANK[message.status];

        const updateData: Prisma.MessageUpdateInput = {
          ...(shouldAdvanceStatus ? { status: mappedStatus } : {}),
          ...(mappedStatus === MessageStatus.SENT && !message.sentAt ? { sentAt: eventDate } : {}),
          ...(mappedStatus === MessageStatus.DELIVERED && !message.deliveredAt
            ? { deliveredAt: eventDate }
            : {}),
          ...(mappedStatus === MessageStatus.READ && !message.readAt
            ? { readAt: eventDate, deliveredAt: message.deliveredAt ?? eventDate }
            : {}),
          ...(mappedStatus === MessageStatus.FAILED
            ? {
                failedAt: eventDate,
                errorCode: firstErr?.code ? String(firstErr.code) : message.errorCode,
                errorReason: firstErr?.message
                  ? String(firstErr.message)
                  : firstErr?.title
                    ? String(firstErr.title)
                    : message.errorReason,
              }
            : {}),
          ...(typeof pricing.billable === 'boolean' ? { billable: pricing.billable } : {}),
        };

        const updatedMsg = await prisma.message.update({
          where: { id: message.id },
          data: updateData,
        });

        await recomputeCampaignActuals(message.campaignId);

        emitCampaignEvent(message.businessId, message.campaignId, 'message:status', {
          messageId: updatedMsg.id,
          campaignId: message.campaignId,
          metaMessageId,
          status: updatedMsg.status,
          deliveredAt: updatedMsg.deliveredAt,
          readAt: updatedMsg.readAt,
          errorReason: updatedMsg.errorReason,
        });
      }

      // 2. Handle customer inbound opt-out keywords (STOP / UNSUBSCRIBE / OPTOUT)
      const inboundMessages = Array.isArray(value.messages) ? value.messages : [];
      for (const inbound of inboundMessages as Array<Record<string, unknown>>) {
        const fromRaw = inbound.from ? String(inbound.from) : '';
        const textObj = (inbound.text || {}) as Record<string, unknown>;
        const body = String(textObj.body || '').trim().toUpperCase();
        if (!fromRaw || !account) continue;

        if (['STOP', 'UNSUBSCRIBE', 'OPT OUT', 'OPTOUT', 'CANCEL'].includes(body)) {
          const e164 = fromRaw.startsWith('+') ? fromRaw : `+${fromRaw}`;
          const contact = await prisma.contact.findUnique({
            where: {
              businessId_phoneE164: {
                businessId: account.businessId,
                phoneE164: e164,
              },
            },
          });

          if (contact) {
            const now = new Date();
            await prisma.contact.update({
              where: { id: contact.id },
              data: {
                optInStatus: OptInStatus.OPTED_OUT,
                optOutTimestamp: now,
              },
            });
            await prisma.contactConsentRecord.create({
              data: {
                businessId: account.businessId,
                contactId: contact.id,
                consentStatus: OptInStatus.OPTED_OUT,
                source: 'WhatsApp Inbound Keyword',
                notes: `Customer replied "${body}"`,
              },
            });
            emitBusinessEvent(account.businessId, 'contact:optout', {
              contactId: contact.id,
              phoneE164: e164,
            });
          }
        }
      }
    }
  }
}

