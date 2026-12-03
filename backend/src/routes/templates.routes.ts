import { Router } from 'express';
import { MessageCategory, TemplateHeaderType, TemplateStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { syncTemplatesFromMeta } from '../services/whatsappService';
import { logAudit } from '../services/auditService';

const router = Router();
router.use(requireAuth);

const draftTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .regex(/^[a-z0-9_]+$/, 'Template name must use lowercase letters, numbers, and underscores'),
  category: z.nativeEnum(MessageCategory),
  language: z.string().trim().default('en'),
  headerType: z.nativeEnum(TemplateHeaderType).default(TemplateHeaderType.NONE),
  headerText: z.string().optional(),
  bodyText: z.string().trim().min(1, 'Template body is required'),
  footerText: z.string().optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const templates = await prisma.messageTemplate.findMany({
      where: {
        businessId: req.auth!.businessId,
        ...(status && Object.values(TemplateStatus).includes(status as TemplateStatus)
          ? { status: status as TemplateStatus }
          : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ templates });
  } catch (err) {
    next(err);
  }
});

router.post('/sync', async (req, res) => {
  try {
    const templates = await syncTemplatesFromMeta(req.auth!.businessId);
    await logAudit({
      businessId: req.auth!.businessId,
      adminId: req.auth!.adminId,
      action: 'TEMPLATES_SYNCED_META',
      entityType: 'MessageTemplate',
      metadata: { count: templates.length },
      ipAddress: req.ip,
    });
    res.json({ syncedCount: templates.length, templates });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = draftTemplateSchema.parse(req.body);
    const matches = parsed.bodyText.match(/\{\{\d+\}\}/g) || [];
    const variableCount = new Set(matches).size;

    const template = await prisma.messageTemplate.upsert({
      where: {
        businessId_name_language: {
          businessId: req.auth!.businessId,
          name: parsed.name,
          language: parsed.language,
        },
      },
      update: {
        category: parsed.category,
        headerType: parsed.headerType,
        headerText: parsed.headerText || null,
        bodyText: parsed.bodyText,
        footerText: parsed.footerText || null,
        variableCount,
      },
      create: {
        businessId: req.auth!.businessId,
        name: parsed.name,
        category: parsed.category,
        language: parsed.language,
        // Never mark locally-created drafts as APPROVED; approval must come from Meta sync
        status: TemplateStatus.PENDING,
        headerType: parsed.headerType,
        headerText: parsed.headerText || null,
        bodyText: parsed.bodyText,
        footerText: parsed.footerText || null,
        variableCount,
      },
    });

    res.status(201).json({ template });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.messageTemplate.findFirst({
      where: { id: req.params.id, businessId: req.auth!.businessId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }
    await prisma.messageTemplate.delete({ where: { id: existing.id } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;

