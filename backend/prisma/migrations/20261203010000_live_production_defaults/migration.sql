-- AlterTable
ALTER TABLE "whatsapp_accounts" ALTER COLUMN "sandbox_mode" SET DEFAULT false;

-- AlterTable
ALTER TABLE "system_settings" ALTER COLUMN "platform_markup_percentage" SET DEFAULT 0,
ALTER COLUMN "fixed_campaign_fee" SET DEFAULT 149;

