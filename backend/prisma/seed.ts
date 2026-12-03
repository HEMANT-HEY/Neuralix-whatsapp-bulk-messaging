import dotenv from 'dotenv';
import path from 'path';
import { PrismaClient, MessageCategory, AdminRole } from '@prisma/client';
import argon2 from 'argon2';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });

const prisma = new PrismaClient();

async function main() {
  const initialPassword = process.env.ADMIN_INITIAL_PASSWORD;
  if (!initialPassword || initialPassword.trim().length < 8) {
    throw new Error(
      'ADMIN_INITIAL_PASSWORD environment variable must be set (minimum 8 characters) before running seed.',
    );
  }

  const business = await prisma.business.upsert({
    where: { id: 'neuralix-default-business' },
    update: {},
    create: {
      id: 'neuralix-default-business',
      name: 'Neuralix Apps Solutions',
      legalName: 'Neuralix Apps Solutions Pvt. Ltd.',
      country: 'India',
      currency: 'INR',
      walletBalance: 0,
      minimumWalletBalance: 500,
      email: process.env.ADMIN_RECOVERY_EMAIL || 'admin@neuralix.ai',
      website: 'https://neuralix.ai',
    },
  });

  const passwordHash = await argon2.hash(initialPassword, {
    type: argon2.argon2id,
  });

  await prisma.admin.upsert({
    where: { username: '8306844214' },
    update: {
      businessId: business.id,
      mobile: '8306844214',
      role: AdminRole.SUPER_ADMIN,
      isActive: true,
    },
    create: {
      businessId: business.id,
      username: '8306844214',
      mobile: '8306844214',
      email: process.env.ADMIN_RECOVERY_EMAIL || 'admin@neuralix.ai',
      fullName: 'Super Administrator',
      passwordHash,
      role: AdminRole.SUPER_ADMIN,
      mustChangePassword: true,
      isActive: true,
    },
  });

  await prisma.systemSetting.upsert({
    where: { businessId: business.id },
    update: {
      fixedCampaignFee: 149,
      platformMarkupPercentage: 0,
    },
    create: {
      businessId: business.id,
      gstPercentage: 18,
      platformMarkupPercentage: 0,
      fixedCampaignFee: 149,
      minimumWalletBalance: 500,
      defaultCurrency: 'INR',
      campaignConcurrency: 5,
      messagesPerSecond: 20,
      retryAttempts: 3,
      maskPhoneNumbers: true,
      dataRetentionDays: 365,
      notificationEmail: process.env.ADMIN_RECOVERY_EMAIL || 'admin@neuralix.ai',
      fcmEnabled: false,
      privacyPolicyText:
        'Neuralix.ai processes customer contact numbers and messaging consent strictly in accordance with applicable Indian data protection laws and Meta WhatsApp Business Policies. Promotional messages are dispatched only to verified opted-in recipients.',
      termsText:
        'Use of the Neuralix.ai WhatsApp Bulk Messaging Platform is subject to official Meta WhatsApp Business Platform Terms, opt-in compliance, and applicable template approval rules.',
    },
  });

  const metaIndiaRateCard: Array<{ category: MessageCategory; unitPrice: number }> = [
    { category: MessageCategory.MARKETING, unitPrice: 0.8631 },
    { category: MessageCategory.UTILITY, unitPrice: 0.115 },
    { category: MessageCategory.AUTHENTICATION, unitPrice: 0.115 },
    { category: MessageCategory.SERVICE, unitPrice: 0.115 },
  ];

  const now = new Date();
  for (const item of metaIndiaRateCard) {
    await prisma.pricingRate.upsert({
      where: {
        businessId_countryCode_category: {
          businessId: business.id,
          countryCode: 'IN',
          category: item.category,
        },
      },
      update: {
        unitPrice: item.unitPrice,
        sourceUrl: 'https://developers.facebook.com/docs/whatsapp/pricing',
        lastVerifiedAt: now,
      },
      create: {
        businessId: business.id,
        countryCode: 'IN',
        countryName: 'India',
        currency: 'INR',
        category: item.category,
        unitPrice: item.unitPrice,
        providerRate: 0,
        customerSellingPrice: 0,
        effectiveDate: now,
        sourceUrl: 'https://developers.facebook.com/docs/whatsapp/pricing',
        lastVerifiedAt: now,
        isActive: true,
      },
    });
  }

  console.log('Seed completed successfully for business:', business.name);
  console.log('Super-admin username/mobile: 8306844214 (must change password on first login).');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

