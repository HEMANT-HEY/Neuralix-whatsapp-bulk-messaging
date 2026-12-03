import { Router } from 'express';
import multer from 'multer';
import { OptInStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { logAudit } from '../services/auditService';
import {
  commitContactImport,
  normalizePhoneNumber,
  ParsedImportRow,
  parseUploadBuffer,
  previewContactImport,
} from '../services/contactService';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

const contactSchema = z.object({
  fullName: z.string().trim().min(1, 'Customer name is required'),
  phone: z.string().trim().min(6, 'Phone number is required'),
  email: z.string().trim().email().optional().or(z.literal('')),
  city: z.string().trim().optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  optInStatus: z.nativeEnum(OptInStatus).default(OptInStatus.PENDING),
  optInSource: z.string().trim().optional(),
});

router.get('/sample-template', (_req, res) => {
  const sampleCsv = [
    'customer_name,phone_number,email,city,tags,opt_in_status,opt_in_source',
    'Aarav Sharma,+919876543210,aarav@example.com,Mumbai,"VIP;Festival2026",OPTED_IN,Website Checkout',
    'Priya Patel,9820123456,priya@example.com,Ahmedabad,"Retail",OPTED_IN,Store Signup',
    'Rohan Verma,+919811223344,rohan@example.com,Delhi,"Prospect",PENDING,Trade Show',
  ].join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="neuralix-contacts-template.csv"');
  res.send(sampleCsv);
});

router.get('/tags', async (req, res, next) => {
  try {
    const tags = await prisma.contactTag.findMany({
      where: { businessId: req.auth!.businessId },
      include: { _count: { select: { contacts: true } } },
      orderBy: { name: 'asc' },
    });
    res.json({ tags });
  } catch (err) {
    next(err);
  }
});

router.get('/imports', async (req, res, next) => {
  try {
    const imports = await prisma.contactImport.findMany({
      where: { businessId: req.auth!.businessId },
      include: { admin: { select: { fullName: true, username: true } } },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    res.json({ imports });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const businessId = req.auth!.businessId;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const tag = typeof req.query.tag === 'string' ? req.query.tag.trim() : '';
    const optInStatus = typeof req.query.optInStatus === 'string' ? req.query.optInStatus : '';
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 25)));

    const where: Prisma.ContactWhereInput = {
      businessId,
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { phoneE164: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { city: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(optInStatus && Object.values(OptInStatus).includes(optInStatus as OptInStatus)
        ? { optInStatus: optInStatus as OptInStatus }
        : {}),
      ...(tag
        ? {
            tags: {
              some: {
                tag: { name: tag },
              },
            },
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.contact.count({ where }),
      prisma.contact.findMany({
        where,
        include: {
          tags: { include: { tag: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    res.json({
      total,
      page,
      pageSize,
      items: items.map((c) => ({
        ...c,
        tags: c.tags.map((t) => t.tag),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = contactSchema.parse(req.body);
    const phoneCheck = normalizePhoneNumber(parsed.phone, 'IN');
    if (!phoneCheck.valid || !phoneCheck.e164) {
      res.status(400).json({ error: phoneCheck.error || 'Invalid phone number' });
      return;
    }

    const businessId = req.auth!.businessId;
    const duplicate = await prisma.contact.findUnique({
      where: {
        businessId_phoneE164: { businessId, phoneE164: phoneCheck.e164 },
      },
    });
    if (duplicate) {
      res.status(409).json({ error: `Contact with phone ${phoneCheck.e164} already exists.` });
      return;
    }

    const now = new Date();
    const created = await prisma.$transaction(async (tx) => {
      const contact = await tx.contact.create({
        data: {
          businessId,
          fullName: parsed.fullName,
          phoneE164: phoneCheck.e164!,
          rawPhone: parsed.phone,
          countryCode: phoneCheck.countryCode || '+91',
          email: parsed.email || null,
          city: parsed.city || null,
          optInStatus: parsed.optInStatus,
          optInSource: parsed.optInSource || 'Manual Admin Entry',
          optInTimestamp: parsed.optInStatus === OptInStatus.OPTED_IN ? now : null,
          optOutTimestamp: parsed.optInStatus === OptInStatus.OPTED_OUT ? now : null,
          isValid: true,
        },
      });

      if (parsed.tags && parsed.tags.length > 0) {
        for (const tagName of parsed.tags) {
          const tag = await tx.contactTag.upsert({
            where: { businessId_name: { businessId, name: tagName } },
            update: {},
            create: { businessId, name: tagName },
          });
          await tx.contactTagAssignment.create({
            data: { contactId: contact.id, tagId: tag.id },
          });
        }
      }

      await tx.contactConsentRecord.create({
        data: {
          businessId,
          contactId: contact.id,
          consentStatus: parsed.optInStatus,
          source: parsed.optInSource || 'Manual Admin Entry',
          ipAddress: req.ip || null,
          recordedByAdminId: req.auth!.adminId,
        },
      });

      return tx.contact.findUnique({
        where: { id: contact.id },
        include: { tags: { include: { tag: true } } },
      });
    });

    await logAudit({
      businessId,
      adminId: req.auth!.adminId,
      action: 'CONTACT_CREATED',
      entityType: 'Contact',
      entityId: created?.id,
      ipAddress: req.ip,
    });

    res.status(201).json({
      contact: created
        ? { ...created, tags: created.tags.map((t) => t.tag) }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const parsed = contactSchema.partial().parse(req.body);
    const businessId = req.auth!.businessId;
    const existing = await prisma.contact.findFirst({
      where: { id: req.params.id, businessId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Contact not found' });
      return;
    }

    let e164 = existing.phoneE164;
    let countryCode = existing.countryCode;
    if (parsed.phone) {
      const check = normalizePhoneNumber(parsed.phone, 'IN');
      if (!check.valid || !check.e164) {
        res.status(400).json({ error: check.error || 'Invalid phone number' });
        return;
      }
      e164 = check.e164;
      countryCode = check.countryCode || '+91';
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextStatus = parsed.optInStatus ?? existing.optInStatus;
      const statusChanged = parsed.optInStatus && parsed.optInStatus !== existing.optInStatus;

      const c = await tx.contact.update({
        where: { id: existing.id },
        data: {
          ...(parsed.fullName ? { fullName: parsed.fullName } : {}),
          phoneE164: e164,
          countryCode,
          ...(parsed.email !== undefined ? { email: parsed.email || null } : {}),
          ...(parsed.city !== undefined ? { city: parsed.city || null } : {}),
          optInStatus: nextStatus,
          ...(parsed.optInSource ? { optInSource: parsed.optInSource } : {}),
          ...(statusChanged && nextStatus === OptInStatus.OPTED_IN
            ? { optInTimestamp: new Date() }
            : {}),
          ...(statusChanged && nextStatus === OptInStatus.OPTED_OUT
            ? { optOutTimestamp: new Date() }
            : {}),
        },
      });

      if (parsed.tags) {
        await tx.contactTagAssignment.deleteMany({ where: { contactId: c.id } });
        for (const tagName of parsed.tags) {
          const tag = await tx.contactTag.upsert({
            where: { businessId_name: { businessId, name: tagName } },
            update: {},
            create: { businessId, name: tagName },
          });
          await tx.contactTagAssignment.create({
            data: { contactId: c.id, tagId: tag.id },
          });
        }
      }

      if (statusChanged) {
        await tx.contactConsentRecord.create({
          data: {
            businessId,
            contactId: c.id,
            consentStatus: nextStatus,
            source: parsed.optInSource || 'Admin Edit',
            ipAddress: req.ip || null,
            recordedByAdminId: req.auth!.adminId,
          },
        });
      }

      return tx.contact.findUnique({
        where: { id: c.id },
        include: { tags: { include: { tag: true } } },
      });
    });

    res.json({
      contact: updated ? { ...updated, tags: updated.tags.map((t) => t.tag) } : null,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.contact.findFirst({
      where: { id: req.params.id, businessId: req.auth!.businessId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Contact not found' });
      return;
    }

    await prisma.contact.delete({ where: { id: existing.id } });
    await logAudit({
      businessId: req.auth!.businessId,
      adminId: req.auth!.adminId,
      action: 'CONTACT_DELETED',
      entityType: 'Contact',
      entityId: existing.id,
      ipAddress: req.ip,
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post('/import/preview', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Please upload a CSV or Excel (.xlsx) file' });
      return;
    }

    const requireOptIn = req.body?.requireOptIn === 'true' || req.body?.requireOptIn === true;
    const rawRows = await parseUploadBuffer(req.file.buffer, req.file.originalname);
    const preview = await previewContactImport(req.auth!.businessId, rawRows, {
      defaultCountry: 'IN',
      requireOptIn,
    });

    res.json({
      fileName: req.file.originalname,
      ...preview,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/import/commit', async (req, res, next) => {
  try {
    const bodySchema = z.object({
      fileName: z.string().min(1),
      rows: z.array(z.any()).min(1),
    });
    const parsed = bodySchema.parse(req.body);

    const result = await commitContactImport({
      businessId: req.auth!.businessId,
      adminId: req.auth!.adminId,
      fileName: parsed.fileName,
      rows: parsed.rows as ParsedImportRow[],
      ipAddress: req.ip,
    });

    await logAudit({
      businessId: req.auth!.businessId,
      adminId: req.auth!.adminId,
      action: 'CONTACTS_BULK_IMPORTED',
      entityType: 'ContactImport',
      entityId: result.importRecord.id,
      metadata: {
        fileName: parsed.fileName,
        importedCount: result.importedCount,
        rejectedCount: result.rejectedCount,
      },
      ipAddress: req.ip,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;

