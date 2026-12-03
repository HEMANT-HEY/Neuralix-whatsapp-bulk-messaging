import { Router } from 'express';
import { MessageCategory } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { calculateCampaignCost } from '../services/pricingService';

const router = Router();
router.use(requireAuth);

const calcSchema = z.object({
  category: z.nativeEnum(MessageCategory),
  recipientsCount: z.coerce.number().int().min(0).max(10_000_000),
  countryCode: z.string().default('IN'),
  overrideMetaRate: z.coerce.number().min(0).optional(),
  overrideProviderRate: z.coerce.number().min(0).optional(),
  overridePlatformFee: z.coerce.number().min(0).optional(),
  overrideGstPercentage: z.coerce.number().min(0).max(100).optional(),
  overrideSellingPricePerMessage: z.coerce.number().min(0).optional(),
});

router.get('/rates', async (req, res, next) => {
  try {
    const businessId = req.auth!.businessId;
    const [rates, providerCharges, settings] = await Promise.all([
      prisma.pricingRate.findMany({
        where: { businessId },
        orderBy: [{ countryCode: 'asc' }, { category: 'asc' }],
      }),
      prisma.providerCharge.findMany({
        where: { businessId },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.systemSetting.findUnique({ where: { businessId } }),
    ]);

    res.json({ rates, providerCharges, settings });
  } catch (err) {
    next(err);
  }
});

router.post('/estimate', async (req, res, next) => {
  try {
    const parsed = calcSchema.parse(req.body);
    const result = await calculateCampaignCost({
      businessId: req.auth!.businessId,
      ...parsed,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;

