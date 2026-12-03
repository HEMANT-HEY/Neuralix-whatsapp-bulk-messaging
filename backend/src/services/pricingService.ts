import { MessageCategory, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';

export interface CostCalculationInput {
  businessId: string;
  category: MessageCategory;
  recipientsCount: number;
  countryCode?: string;
  overrideMetaRate?: number;
  overrideProviderRate?: number;
  overridePlatformFee?: number;
  overrideGstPercentage?: number;
  overrideSellingPricePerMessage?: number;
}

export interface CostBreakdown {
  isEstimate: true;
  disclaimer: string;
  currency: string;
  countryCode: string;
  category: MessageCategory;
  recipientsCount: number;
  metaRatePerMessage: number;
  providerRatePerMessage: number;
  platformFee: number;
  gstPercentage: number;
  customerSellingPricePerMessage: number;
  metaEstimatedCost: number;
  providerEstimatedCost: number;
  platformEstimatedFee: number;
  subtotal: number;
  gstAmount: number;
  totalEstimatedCost: number;
  estimatedCostPerMessage: number;
  estimatedCustomerBilling: number;
  estimatedGrossMargin: number;
  rateCardMetadata: {
    effectiveDate: string | null;
    sourceUrl: string | null;
    lastVerifiedAt: string | null;
    isConfigured: boolean;
  };
}

function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function calculateCampaignCost(
  input: CostCalculationInput,
): Promise<CostBreakdown> {
  const countryCode = (input.countryCode || 'IN').toUpperCase();
  const count = Math.max(0, Math.floor(input.recipientsCount || 0));

  const [rateRow, settings, activeProviderCharges] = await Promise.all([
    prisma.pricingRate.findUnique({
      where: {
        businessId_countryCode_category: {
          businessId: input.businessId,
          countryCode,
          category: input.category,
        },
      },
    }),
    prisma.systemSetting.findUnique({
      where: { businessId: input.businessId },
    }),
    prisma.providerCharge.findMany({
      where: { businessId: input.businessId, isActive: true },
    }),
  ]);

  const defaultProviderPerMsg = activeProviderCharges
    .filter((c) => c.chargeType === 'PER_MESSAGE')
    .reduce((acc, c) => acc + Number(c.amount), 0);

  const defaultFixedProvider = activeProviderCharges
    .filter((c) => c.chargeType === 'FIXED_CAMPAIGN')
    .reduce((acc, c) => acc + Number(c.amount), 0);

  const metaRate =
    input.overrideMetaRate !== undefined
      ? Math.max(0, input.overrideMetaRate)
      : rateRow
        ? Number(rateRow.unitPrice)
        : 0;

  const providerRate =
    input.overrideProviderRate !== undefined
      ? Math.max(0, input.overrideProviderRate)
      : rateRow && Number(rateRow.providerRate) > 0
        ? Number(rateRow.providerRate)
        : defaultProviderPerMsg;

  const fixedFee =
    input.overridePlatformFee !== undefined
      ? Math.max(0, input.overridePlatformFee)
      : (settings ? Number(settings.fixedCampaignFee) : 0) + defaultFixedProvider;

  const gstPct =
    input.overrideGstPercentage !== undefined
      ? Math.max(0, input.overrideGstPercentage)
      : settings
        ? Number(settings.gstPercentage)
        : 18;

  const markupPct = settings ? Number(settings.platformMarkupPercentage) : 0;

  const metaCost = round4(count * metaRate);
  const providerCost = round4(count * providerRate);
  const markupFee = count > 0 ? round4(((metaCost + providerCost) * markupPct) / 100) : 0;
  const platformFee = round4((count > 0 ? fixedFee : 0) + markupFee);

  const subtotal = round4(metaCost + providerCost + platformFee);
  const gstAmount = round4((subtotal * gstPct) / 100);
  const totalEstimatedCost = round2(subtotal + gstAmount);
  const estimatedCostPerMessage = count > 0 ? round4(totalEstimatedCost / count) : 0;

  const configuredSellingPerMsg =
    input.overrideSellingPricePerMessage !== undefined
      ? Math.max(0, input.overrideSellingPricePerMessage)
      : rateRow && Number(rateRow.customerSellingPrice) > 0
        ? Number(rateRow.customerSellingPrice)
        : estimatedCostPerMessage;

  const estimatedCustomerBilling = round2(count * configuredSellingPerMsg);
  const internalCostExGst = round2(metaCost + providerCost);
  const estimatedGrossMargin = round2(subtotal - internalCostExGst);

  return {
    isEstimate: true,
    disclaimer:
      'Estimated campaign cost only. Final charges depend strictly on eligible billable messages confirmed by Meta WhatsApp Cloud API delivery & pricing webhook events.',
    currency: rateRow?.currency || settings?.defaultCurrency || 'INR',
    countryCode,
    category: input.category,
    recipientsCount: count,
    metaRatePerMessage: round4(metaRate),
    providerRatePerMessage: round4(providerRate),
    platformFee: round2(platformFee),
    gstPercentage: round2(gstPct),
    customerSellingPricePerMessage: round4(configuredSellingPerMsg),
    metaEstimatedCost: round2(metaCost),
    providerEstimatedCost: round2(providerCost),
    platformEstimatedFee: round2(platformFee),
    subtotal: round2(subtotal),
    gstAmount: round2(gstAmount),
    totalEstimatedCost,
    estimatedCostPerMessage,
    estimatedCustomerBilling,
    estimatedGrossMargin,
    rateCardMetadata: {
      effectiveDate: rateRow?.effectiveDate ? rateRow.effectiveDate.toISOString() : null,
      sourceUrl: rateRow?.sourceUrl || 'https://developers.facebook.com/docs/whatsapp/pricing',
      lastVerifiedAt: rateRow?.lastVerifiedAt ? rateRow.lastVerifiedAt.toISOString() : null,
      isConfigured: Boolean(rateRow && Number(rateRow.unitPrice) > 0),
    },
  };
}

/**
 * Recomputes actual campaign spend strictly from real message delivery/billing records.
 */
export async function recomputeCampaignActuals(campaignId: string): Promise<void> {
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: {
      business: {
        include: { systemSettings: true },
      },
    },
  });
  if (!campaign) return;

  const [statusGroups, billableMessages, pricingRate] = await Promise.all([
    prisma.message.groupBy({
      by: ['status'],
      where: { campaignId },
      _count: { _all: true },
    }),
    prisma.message.findMany({
      where: {
        campaignId,
        OR: [{ billable: true }, { status: { in: ['DELIVERED', 'READ'] } }],
      },
      select: { actualCost: true, billable: true },
    }),
    prisma.pricingRate.findUnique({
      where: {
        businessId_countryCode_category: {
          businessId: campaign.businessId,
          countryCode: 'IN',
          category: campaign.category,
        },
      },
    }),
  ]);

  const counts: Record<string, number> = {
    QUEUED: 0,
    SENT: 0,
    DELIVERED: 0,
    READ: 0,
    FAILED: 0,
  };
  for (const g of statusGroups) {
    counts[g.status] = g._count._all;
  }

  // Note: READ messages are also delivered; SENT messages that progressed to DELIVERED/READ are tracked in their current status.
  const sentTotal = counts.SENT + counts.DELIVERED + counts.READ;
  const deliveredTotal = counts.DELIVERED + counts.READ;
  const readTotal = counts.READ;

  const unitMetaPrice = pricingRate ? Number(pricingRate.unitPrice) : 0;
  const providerPerMsg = pricingRate ? Number(pricingRate.providerRate) : 0;
  const sellingPerMsg = pricingRate ? Number(pricingRate.customerSellingPrice) : 0;

  let actualMetaCost = 0;
  for (const m of billableMessages) {
    actualMetaCost += m.actualCost !== null ? Number(m.actualCost) : unitMetaPrice;
  }

  const billableCount = billableMessages.length;
  const actualProviderCost = round4(billableCount * providerPerMsg);

  const settings = campaign.business.systemSettings;
  const fixedFee = settings ? Number(settings.fixedCampaignFee) : 0;
  const markupPct = settings ? Number(settings.platformMarkupPercentage) : 0;
  const gstPct = settings ? Number(settings.gstPercentage) : 18;

  const actualPlatformFee =
    billableCount > 0
      ? round4(fixedFee + ((actualMetaCost + actualProviderCost) * markupPct) / 100)
      : 0;

  const actualSubtotal = round4(actualMetaCost + actualProviderCost + actualPlatformFee);
  const actualGst = round4((actualSubtotal * gstPct) / 100);
  const actualTotalCost = round2(actualSubtotal + actualGst);

  const customerBilledAmount =
    sellingPerMsg > 0 ? round2(billableCount * sellingPerMsg) : actualTotalCost;
  const grossMargin = round2(customerBilledAmount - (actualMetaCost + actualProviderCost));

  await prisma.campaign.update({
    where: { id: campaignId },
    data: {
      queuedCount: counts.QUEUED,
      sentCount: sentTotal,
      deliveredCount: deliveredTotal,
      readCount: readTotal,
      failedCount: counts.FAILED,
      actualMetaCost: new Prisma.Decimal(round4(actualMetaCost)),
      actualProviderCost: new Prisma.Decimal(round4(actualProviderCost)),
      actualPlatformFee: new Prisma.Decimal(round4(actualPlatformFee)),
      actualGst: new Prisma.Decimal(round4(actualGst)),
      actualTotalCost: new Prisma.Decimal(actualTotalCost),
      customerBilledAmount: new Prisma.Decimal(customerBilledAmount),
      grossMargin: new Prisma.Decimal(grossMargin),
    },
  });
}

