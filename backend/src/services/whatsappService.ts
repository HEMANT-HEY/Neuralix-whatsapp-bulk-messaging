import axios from 'axios';
import { MessageCategory, Prisma, TemplateHeaderType, TemplateStatus, WhatsAppAccountStatus } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { decryptSecret, encryptSecret } from '../utils/crypto';

const GRAPH_BASE = `https://graph.facebook.com/${env.META_GRAPH_API_VERSION}`;

export interface SafeWhatsAppAccountView {
  id: string;
  businessId: string;
  metaBusinessAccountId: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  appId: string | null;
  hasAccessToken: boolean;
  hasAppSecret: boolean;
  hasWebhookVerifyToken: boolean;
  status: WhatsAppAccountStatus;
  sandboxMode: boolean;
  messagingLimitTier: string | null;
  qualityRating: string | null;
  webhookSubscribed: boolean;
  lastVerifiedAt: Date | null;
  lastError: string | null;
  embeddedSignupEnabled: boolean;
  embeddedSignupConfigId: string | null;
  webhookCallbackUrl: string;
  updatedAt: Date;
}

export function toSafeWhatsAppView(account: {
  id: string;
  businessId: string;
  metaBusinessAccountId: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  appId: string | null;
  encryptedAccessToken: string | null;
  appSecretEncrypted: string | null;
  webhookVerifyTokenEnc: string | null;
  status: WhatsAppAccountStatus;
  sandboxMode: boolean;
  messagingLimitTier: string | null;
  qualityRating: string | null;
  webhookSubscribed: boolean;
  lastVerifiedAt: Date | null;
  lastError: string | null;
  embeddedSignupEnabled: boolean;
  embeddedSignupConfigId: string | null;
  updatedAt: Date;
}): SafeWhatsAppAccountView {
  return {
    id: account.id,
    businessId: account.businessId,
    metaBusinessAccountId: account.metaBusinessAccountId,
    wabaId: account.wabaId,
    phoneNumberId: account.phoneNumberId,
    displayPhoneNumber: account.displayPhoneNumber,
    verifiedName: account.verifiedName,
    appId: account.appId,
    hasAccessToken: Boolean(account.encryptedAccessToken),
    hasAppSecret: Boolean(account.appSecretEncrypted),
    hasWebhookVerifyToken: Boolean(account.webhookVerifyTokenEnc),
    status: account.status,
    sandboxMode: account.sandboxMode,
    messagingLimitTier: account.messagingLimitTier,
    qualityRating: account.qualityRating,
    webhookSubscribed: account.webhookSubscribed,
    lastVerifiedAt: account.lastVerifiedAt,
    lastError: account.lastError,
    embeddedSignupEnabled: account.embeddedSignupEnabled,
    embeddedSignupConfigId: account.embeddedSignupConfigId,
    webhookCallbackUrl: `${env.BACKEND_PUBLIC_URL.replace(/\/$/, '')}/api/webhooks/meta`,
    updatedAt: account.updatedAt,
  };
}

export async function getDecryptedAccessToken(accountId: string): Promise<string | null> {
  const account = await prisma.whatsAppAccount.findUnique({ where: { id: accountId } });
  if (!account || !account.encryptedAccessToken || !account.tokenIv || !account.tokenAuthTag) {
    return null;
  }
  return decryptSecret(account.encryptedAccessToken, account.tokenIv, account.tokenAuthTag);
}

export async function getDecryptedWebhookToken(businessId: string): Promise<string | null> {
  const account = await prisma.whatsAppAccount.findFirst({
    where: { businessId, webhookVerifyTokenEnc: { not: null } },
    orderBy: { updatedAt: 'desc' },
  });
  if (
    !account ||
    !account.webhookVerifyTokenEnc ||
    !account.webhookVerifyIv ||
    !account.webhookVerifyAuthTag
  ) {
    return env.META_WEBHOOK_VERIFY_TOKEN || null;
  }
  return decryptSecret(
    account.webhookVerifyTokenEnc,
    account.webhookVerifyIv,
    account.webhookVerifyAuthTag,
  );
}

export async function getDecryptedAppSecret(phoneNumberId?: string): Promise<string | null> {
  const account = await prisma.whatsAppAccount.findFirst({
    where: phoneNumberId
      ? { phoneNumberId, appSecretEncrypted: { not: null } }
      : { appSecretEncrypted: { not: null } },
    orderBy: { updatedAt: 'desc' },
  });
  if (!account || !account.appSecretEncrypted || !account.appSecretIv || !account.appSecretAuthTag) {
    return env.META_APP_SECRET || null;
  }
  return decryptSecret(account.appSecretEncrypted, account.appSecretIv, account.appSecretAuthTag);
}

export async function upsertWhatsAppAccount(input: {
  businessId: string;
  metaBusinessAccountId: string;
  wabaId: string;
  phoneNumberId: string;
  accessToken?: string;
  webhookVerifyToken?: string;
  appId?: string;
  appSecret?: string;
  sandboxMode?: boolean;
  embeddedSignupEnabled?: boolean;
  embeddedSignupConfigId?: string;
}) {
  const existing = await prisma.whatsAppAccount.findFirst({
    where: { businessId: input.businessId },
    orderBy: { updatedAt: 'desc' },
  });

  const tokenData = input.accessToken?.trim()
    ? encryptSecret(input.accessToken.trim())
    : null;
  const verifyData = input.webhookVerifyToken?.trim()
    ? encryptSecret(input.webhookVerifyToken.trim())
    : null;
  const secretData = input.appSecret?.trim()
    ? encryptSecret(input.appSecret.trim())
    : null;

  const data: Prisma.WhatsAppAccountUncheckedCreateInput = {
    businessId: input.businessId,
    metaBusinessAccountId: input.metaBusinessAccountId.trim(),
    wabaId: input.wabaId.trim(),
    phoneNumberId: input.phoneNumberId.trim(),
    appId: input.appId?.trim() || existing?.appId || null,
    sandboxMode: input.sandboxMode ?? existing?.sandboxMode ?? false,
    embeddedSignupEnabled: input.embeddedSignupEnabled ?? existing?.embeddedSignupEnabled ?? false,
    embeddedSignupConfigId: input.embeddedSignupConfigId?.trim() || existing?.embeddedSignupConfigId || null,
    encryptedAccessToken: tokenData?.ciphertext ?? existing?.encryptedAccessToken ?? null,
    tokenIv: tokenData?.iv ?? existing?.tokenIv ?? null,
    tokenAuthTag: tokenData?.authTag ?? existing?.tokenAuthTag ?? null,
    webhookVerifyTokenEnc: verifyData?.ciphertext ?? existing?.webhookVerifyTokenEnc ?? null,
    webhookVerifyIv: verifyData?.iv ?? existing?.webhookVerifyIv ?? null,
    webhookVerifyAuthTag: verifyData?.authTag ?? existing?.webhookVerifyAuthTag ?? null,
    appSecretEncrypted: secretData?.ciphertext ?? existing?.appSecretEncrypted ?? null,
    appSecretIv: secretData?.iv ?? existing?.appSecretIv ?? null,
    appSecretAuthTag: secretData?.authTag ?? existing?.appSecretAuthTag ?? null,
    status: input.sandboxMode ? WhatsAppAccountStatus.SANDBOX : existing?.status ?? WhatsAppAccountStatus.DISCONNECTED,
  };

  if (existing) {
    return prisma.whatsAppAccount.update({
      where: { id: existing.id },
      data,
    });
  }

  return prisma.whatsAppAccount.create({ data });
}

export async function verifyWhatsAppConnection(accountId: string) {
  const account = await prisma.whatsAppAccount.findUnique({ where: { id: accountId } });
  if (!account) {
    throw new Error('WhatsApp account configuration not found');
  }

  if (account.sandboxMode) {
    return prisma.whatsAppAccount.update({
      where: { id: account.id },
      data: {
        status: WhatsAppAccountStatus.SANDBOX,
        lastVerifiedAt: new Date(),
        lastError:
          'Sandbox mode active: official Meta Cloud API live sending is disabled until production credentials are configured and sandbox mode is turned off.',
      },
    });
  }

  const accessToken = await getDecryptedAccessToken(account.id);
  if (!accessToken) {
    return prisma.whatsAppAccount.update({
      where: { id: account.id },
      data: {
        status: WhatsAppAccountStatus.ERROR,
        lastError: 'Access token is not configured.',
      },
    });
  }

  try {
    const phoneRes = await axios.get(`${GRAPH_BASE}/${account.phoneNumberId}`, {
      params: {
        fields: 'display_phone_number,verified_name,quality_rating,messaging_limit_tier',
      },
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 12000,
    });

    let webhookSubscribed = false;
    try {
      const subRes = await axios.get(`${GRAPH_BASE}/${account.wabaId}/subscribed_apps`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        timeout: 10000,
      });
      const apps = subRes.data?.data;
      webhookSubscribed = Array.isArray(apps) && apps.length > 0;
    } catch {
      webhookSubscribed = false;
    }

    return prisma.whatsAppAccount.update({
      where: { id: account.id },
      data: {
        status: WhatsAppAccountStatus.CONNECTED,
        displayPhoneNumber: phoneRes.data?.display_phone_number || null,
        verifiedName: phoneRes.data?.verified_name || null,
        qualityRating: phoneRes.data?.quality_rating || null,
        messagingLimitTier: phoneRes.data?.messaging_limit_tier || null,
        webhookSubscribed,
        lastVerifiedAt: new Date(),
        lastError: null,
      },
    });
  } catch (err) {
    const axiosErr = err as { response?: { data?: { error?: { message?: string } } }; message?: string };
    const apiMessage =
      axiosErr.response?.data?.error?.message || axiosErr.message || 'Meta API verification failed';
    return prisma.whatsAppAccount.update({
      where: { id: account.id },
      data: {
        status: WhatsAppAccountStatus.ERROR,
        lastError: apiMessage,
      },
    });
  }
}

export async function subscribeMetaWebhooks(accountId: string) {
  const account = await prisma.whatsAppAccount.findUnique({ where: { id: accountId } });
  if (!account) throw new Error('WhatsApp account not found');
  if (account.sandboxMode) {
    throw new Error('Cannot subscribe live Meta webhooks while in Sandbox mode.');
  }

  const accessToken = await getDecryptedAccessToken(account.id);
  if (!accessToken) {
    throw new Error('Access token missing. Save a valid system user token first.');
  }

  await axios.post(
    `${GRAPH_BASE}/${account.wabaId}/subscribed_apps`,
    {},
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 12000,
    },
  );

  return prisma.whatsAppAccount.update({
    where: { id: account.id },
    data: {
      webhookSubscribed: true,
      lastError: null,
    },
  });
}

function mapCategory(raw?: string): MessageCategory {
  const upper = (raw || '').toUpperCase();
  if (upper === 'UTILITY') return MessageCategory.UTILITY;
  if (upper === 'AUTHENTICATION') return MessageCategory.AUTHENTICATION;
  if (upper === 'SERVICE') return MessageCategory.SERVICE;
  return MessageCategory.MARKETING;
}

function mapTemplateStatus(raw?: string): TemplateStatus {
  const upper = (raw || '').toUpperCase();
  if (upper === 'APPROVED') return TemplateStatus.APPROVED;
  if (upper === 'REJECTED') return TemplateStatus.REJECTED;
  if (upper === 'PAUSED') return TemplateStatus.PAUSED;
  if (upper === 'DISABLED') return TemplateStatus.DISABLED;
  return TemplateStatus.PENDING;
}

export async function syncTemplatesFromMeta(businessId: string) {
  const account = await prisma.whatsAppAccount.findFirst({
    where: { businessId },
    orderBy: { updatedAt: 'desc' },
  });

  if (!account) {
    throw new Error('No WhatsApp account configured. Configure your WABA first.');
  }

  if (account.sandboxMode) {
    throw new Error(
      'Template sync from Meta Cloud API requires live credentials (Sandbox mode is enabled).',
    );
  }

  const accessToken = await getDecryptedAccessToken(account.id);
  if (!accessToken) {
    throw new Error('WhatsApp access token is missing.');
  }

  const res = await axios.get(`${GRAPH_BASE}/${account.wabaId}/message_templates`, {
    params: {
      fields: 'id,name,category,language,status,components',
      limit: 100,
    },
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: 15000,
  });

  const remoteTemplates = Array.isArray(res.data?.data) ? res.data.data : [];
  const synced = [];

  for (const tpl of remoteTemplates) {
    const components: Array<{
      type?: string;
      format?: string;
      text?: string;
      buttons?: unknown[];
    }> = Array.isArray(tpl.components) ? tpl.components : [];

    const headerComp = components.find((c) => c.type === 'HEADER');
    const bodyComp = components.find((c) => c.type === 'BODY');
    const footerComp = components.find((c) => c.type === 'FOOTER');
    const buttonsComp = components.find((c) => c.type === 'BUTTONS');

    let headerType: TemplateHeaderType = TemplateHeaderType.NONE;
    if (headerComp?.format === 'IMAGE') headerType = TemplateHeaderType.IMAGE;
    else if (headerComp?.format === 'DOCUMENT') headerType = TemplateHeaderType.DOCUMENT;
    else if (headerComp?.format === 'VIDEO') headerType = TemplateHeaderType.VIDEO;
    else if (headerComp?.format === 'TEXT' || headerComp?.text) headerType = TemplateHeaderType.TEXT;

    const bodyText = bodyComp?.text || '';
    const matches = bodyText.match(/\{\{\d+\}\}/g) || [];
    const uniqueVars = new Set(matches);

    const record = await prisma.messageTemplate.upsert({
      where: {
        businessId_name_language: {
          businessId,
          name: tpl.name,
          language: tpl.language || 'en',
        },
      },
      update: {
        whatsappAccountId: account.id,
        metaTemplateId: tpl.id ? String(tpl.id) : null,
        category: mapCategory(tpl.category),
        status: mapTemplateStatus(tpl.status),
        headerType,
        headerText: headerComp?.text || null,
        bodyText,
        footerText: footerComp?.text || null,
        buttonsJson: (buttonsComp?.buttons ?? []) as Prisma.InputJsonValue,
        componentsJson: components as Prisma.InputJsonValue,
        variableCount: uniqueVars.size,
        lastSyncedAt: new Date(),
      },
      create: {
        businessId,
        whatsappAccountId: account.id,
        metaTemplateId: tpl.id ? String(tpl.id) : null,
        name: tpl.name,
        category: mapCategory(tpl.category),
        language: tpl.language || 'en',
        status: mapTemplateStatus(tpl.status),
        headerType,
        headerText: headerComp?.text || null,
        bodyText,
        footerText: footerComp?.text || null,
        buttonsJson: (buttonsComp?.buttons ?? []) as Prisma.InputJsonValue,
        componentsJson: components as Prisma.InputJsonValue,
        variableCount: uniqueVars.size,
        lastSyncedAt: new Date(),
      },
    });
    synced.push(record);
  }

  return synced;
}

export interface SendMetaTemplateArgs {
  accountId: string;
  toPhoneE164: string;
  templateName: string;
  languageCode: string;
  bodyParameters: string[];
  headerMediaUrl?: string | null;
  headerMediaType?: string | null;
}

export async function sendMetaTemplateMessage(args: SendMetaTemplateArgs): Promise<{
  metaMessageId: string;
  sandbox: boolean;
}> {
  const account = await prisma.whatsAppAccount.findUnique({ where: { id: args.accountId } });
  if (!account) {
    throw new Error('WhatsApp account not found');
  }

  if (account.sandboxMode || account.status !== WhatsAppAccountStatus.CONNECTED) {
    throw new Error(
      'Official Meta Cloud API sending is disabled because the WhatsApp account is not connected in live mode.',
    );
  }

  const accessToken = await getDecryptedAccessToken(account.id);
  if (!accessToken) {
    throw new Error('Encrypted Meta access token is missing.');
  }

  const components: Record<string, unknown>[] = [];
  if (args.headerMediaUrl && args.headerMediaType) {
    const mediaTypeLower = args.headerMediaType.toLowerCase();
    if (mediaTypeLower === 'image' || mediaTypeLower === 'document' || mediaTypeLower === 'video') {
      components.push({
        type: 'header',
        parameters: [
          {
            type: mediaTypeLower,
            [mediaTypeLower]: { link: args.headerMediaUrl },
          },
        ],
      });
    }
  }

  if (args.bodyParameters.length > 0) {
    components.push({
      type: 'body',
      parameters: args.bodyParameters.map((text) => ({
        type: 'text',
        text: String(text),
      })),
    });
  }

  const cleanRecipient = args.toPhoneE164.replace(/^\+/, '');
  const response = await axios.post(
    `${GRAPH_BASE}/${account.phoneNumberId}/messages`,
    {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: cleanRecipient,
      type: 'template',
      template: {
        name: args.templateName,
        language: { code: args.languageCode || 'en' },
        ...(components.length > 0 ? { components } : {}),
      },
    },
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    },
  );

  const metaMessageId = response.data?.messages?.[0]?.id;
  if (!metaMessageId) {
    throw new Error('Meta API accepted request but did not return a message ID');
  }

  return { metaMessageId, sandbox: false };
}

/**
 * Exchanges a Meta Embedded Signup OAuth authorization code for a business access token,
 * encrypts it at rest, saves the client's WABA & Phone Number ID, and verifies connection.
 */
export async function exchangeEmbeddedSignupCode(input: {
  businessId: string;
  code: string;
  wabaId: string;
  phoneNumberId: string;
  metaBusinessAccountId?: string;
  appId?: string;
  appSecret?: string;
}) {
  const appId = input.appId?.trim() || env.META_APP_ID;
  const appSecret = input.appSecret?.trim() || env.META_APP_SECRET;
  if (!appId || !appSecret) {
    throw new Error('Meta App ID and App Secret are required for Embedded Signup token exchange.');
  }

  const tokenRes = await axios.get(`${GRAPH_BASE}/oauth/access_token`, {
    params: {
      client_id: appId,
      client_secret: appSecret,
      code: input.code,
    },
    timeout: 15000,
  });

  const accessToken = tokenRes.data?.access_token;
  if (!accessToken) {
    throw new Error('Meta Embedded Signup did not return an access token.');
  }

  const saved = await upsertWhatsAppAccount({
    businessId: input.businessId,
    metaBusinessAccountId: input.metaBusinessAccountId || input.wabaId,
    wabaId: input.wabaId,
    phoneNumberId: input.phoneNumberId,
    accessToken,
    appId,
    appSecret,
    sandboxMode: false,
    embeddedSignupEnabled: true,
  });

  return verifyWhatsAppConnection(saved.id);
}

