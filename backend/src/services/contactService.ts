import { OptInStatus, Prisma } from '@prisma/client';
import { parse } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { CountryCode, parsePhoneNumberFromString } from 'libphonenumber-js';
import { prisma } from '../lib/prisma';

export interface ParsedImportRow {
  rowNumber: number;
  fullName: string;
  rawPhone: string;
  normalizedPhone: string | null;
  countryCode: string | null;
  email: string | null;
  city: string | null;
  tags: string[];
  optInStatus: OptInStatus;
  optInSource: string | null;
  status: 'VALID' | 'DUPLICATE_IN_FILE' | 'DUPLICATE_IN_DB' | 'INVALID_PHONE' | 'MISSING_CONSENT';
  reason: string | null;
}

export function normalizePhoneNumber(
  rawPhone: string,
  defaultCountry: CountryCode = 'IN',
): { valid: boolean; e164: string | null; countryCode: string | null; error: string | null } {
  const cleaned = String(rawPhone || '').trim();
  if (!cleaned) {
    return { valid: false, e164: null, countryCode: null, error: 'Missing phone number' };
  }

  try {
    const parsed = parsePhoneNumberFromString(cleaned, defaultCountry);
    if (!parsed || !parsed.isValid()) {
      return {
        valid: false,
        e164: null,
        countryCode: null,
        error: 'Invalid phone number or country code',
      };
    }

    return {
      valid: true,
      e164: parsed.number,
      countryCode: `+${parsed.countryCallingCode}`,
      error: null,
    };
  } catch {
    return { valid: false, e164: null, countryCode: null, error: 'Unparseable phone format' };
  }
}

function parseConsentValue(raw: unknown): OptInStatus {
  const val = String(raw ?? '')
    .trim()
    .toUpperCase();
  if (['OPTED_IN', 'YES', 'TRUE', '1', 'SUBSCRIBED', 'CONSENTED'].includes(val)) {
    return OptInStatus.OPTED_IN;
  }
  if (['OPTED_OUT', 'NO', 'FALSE', '0', 'UNSUBSCRIBED'].includes(val)) {
    return OptInStatus.OPTED_OUT;
  }
  return OptInStatus.PENDING;
}

function normalizeHeaderKey(key: string): string {
  return key.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function extractField(record: Record<string, unknown>, candidates: string[]): string {
  for (const [k, v] of Object.entries(record)) {
    if (candidates.includes(normalizeHeaderKey(k))) {
      return String(v ?? '').trim();
    }
  }
  return '';
}

export async function parseUploadBuffer(
  buffer: Buffer,
  fileName: string,
): Promise<Record<string, unknown>[]> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.csv')) {
    return parse(buffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
    }) as Record<string, unknown>[];
  }

  if (lower.endsWith('.xlsx')) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) return [];

    const headers: string[] = [];
    const rows: Record<string, unknown>[] = [];
    worksheet.eachRow((row, rowIndex) => {
      const values = row.values as unknown[];
      if (rowIndex === 1) {
        for (let i = 1; i < values.length; i++) {
          headers[i] = String(values[i] ?? `col_${i}`).trim();
        }
      } else {
        const obj: Record<string, unknown> = {};
        let hasData = false;
        for (let i = 1; i < headers.length; i++) {
          const val = values[i];
          if (val !== undefined && val !== null && String(val).trim() !== '') {
            hasData = true;
          }
          obj[headers[i]] = val ?? '';
        }
        if (hasData) rows.push(obj);
      }
    });
    return rows;
  }

  throw new Error('Unsupported file format. Please upload a .csv or .xlsx file.');
}

export async function previewContactImport(
  businessId: string,
  rawRows: Record<string, unknown>[],
  options: { defaultCountry?: CountryCode; requireOptIn?: boolean } = {},
) {
  const defaultCountry = options.defaultCountry || 'IN';
  const requireOptIn = options.requireOptIn ?? false;

  const existingContacts = await prisma.contact.findMany({
    where: { businessId },
    select: { phoneE164: true },
  });
  const existingSet = new Set(existingContacts.map((c) => c.phoneE164));
  const seenInFile = new Set<string>();

  const rows: ParsedImportRow[] = [];

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2; // header is row 1
    const fullName =
      extractField(raw, ['name', 'fullname', 'customername', 'customer', 'firstname']) ||
      'Unnamed Contact';
    const rawPhone = extractField(raw, [
      'phone',
      'phonenumber',
      'mobile',
      'mobilenumber',
      'whatsapp',
      'whatsappnumber',
      'contact',
    ]);
    const email = extractField(raw, ['email', 'emailaddress', 'mail']) || null;
    const city = extractField(raw, ['city', 'location', 'town']) || null;
    const tagsRaw = extractField(raw, ['tags', 'tag', 'segment', 'group']);
    const tags = tagsRaw
      ? tagsRaw
          .split(/[;|,]/)
          .map((t) => t.trim())
          .filter(Boolean)
      : [];
    const optInRaw = extractField(raw, [
      'optin',
      'optinstatus',
      'whatsappoptin',
      'consent',
      'marketingconsent',
    ]);
    const optInSource =
      extractField(raw, ['optinsource', 'consentsource', 'source']) || 'CSV/Excel Import';

    const optInStatus = parseConsentValue(optInRaw);
    const phoneCheck = normalizePhoneNumber(rawPhone, defaultCountry);

    let status: ParsedImportRow['status'] = 'VALID';
    let reason: string | null = null;

    if (!phoneCheck.valid || !phoneCheck.e164) {
      status = 'INVALID_PHONE';
      reason = phoneCheck.error || 'Invalid phone number';
    } else if (seenInFile.has(phoneCheck.e164)) {
      status = 'DUPLICATE_IN_FILE';
      reason = 'Duplicate phone number in uploaded file';
    } else if (existingSet.has(phoneCheck.e164)) {
      status = 'DUPLICATE_IN_DB';
      reason = 'Phone number already exists in contacts';
    } else if (requireOptIn && optInStatus !== OptInStatus.OPTED_IN) {
      status = 'MISSING_CONSENT';
      reason = 'Marketing opt-in consent is required for import';
    }

    if (phoneCheck.e164) {
      seenInFile.add(phoneCheck.e164);
    }

    rows.push({
      rowNumber,
      fullName,
      rawPhone,
      normalizedPhone: phoneCheck.e164,
      countryCode: phoneCheck.countryCode,
      email,
      city,
      tags,
      optInStatus,
      optInSource,
      status,
      reason,
    });
  });

  const summary = {
    totalRows: rows.length,
    validCount: rows.filter((r) => r.status === 'VALID').length,
    duplicateCount: rows.filter(
      (r) => r.status === 'DUPLICATE_IN_FILE' || r.status === 'DUPLICATE_IN_DB',
    ).length,
    invalidCount: rows.filter((r) => r.status === 'INVALID_PHONE').length,
    missingConsentCount: rows.filter((r) => r.status === 'MISSING_CONSENT').length,
  };

  return { summary, rows };
}

export async function commitContactImport(input: {
  businessId: string;
  adminId: string;
  fileName: string;
  rows: ParsedImportRow[];
  ipAddress?: string;
}) {
  const validRows = input.rows.filter((r) => r.status === 'VALID' && r.normalizedPhone);
  const rejectedRows = input.rows.filter((r) => r.status !== 'VALID');

  const tagNames = new Set<string>();
  for (const r of validRows) {
    for (const t of r.tags) tagNames.add(t);
  }

  return prisma.$transaction(async (tx) => {
    const tagMap = new Map<string, string>();
    for (const tagName of tagNames) {
      const tag = await tx.contactTag.upsert({
        where: {
          businessId_name: { businessId: input.businessId, name: tagName },
        },
        update: {},
        create: { businessId: input.businessId, name: tagName },
      });
      tagMap.set(tagName, tag.id);
    }

    let importedCount = 0;
    const now = new Date();

    for (const row of validRows) {
      if (!row.normalizedPhone) continue;
      const contact = await tx.contact.create({
        data: {
          businessId: input.businessId,
          fullName: row.fullName,
          phoneE164: row.normalizedPhone,
          rawPhone: row.rawPhone,
          countryCode: row.countryCode || '+91',
          email: row.email,
          city: row.city,
          optInStatus: row.optInStatus,
          optInSource: row.optInSource,
          optInTimestamp: row.optInStatus === OptInStatus.OPTED_IN ? now : null,
          optOutTimestamp: row.optInStatus === OptInStatus.OPTED_OUT ? now : null,
          isValid: true,
        },
      });

      if (row.tags.length > 0) {
        await tx.contactTagAssignment.createMany({
          data: row.tags
            .map((t) => tagMap.get(t))
            .filter((id): id is string => Boolean(id))
            .map((tagId) => ({ contactId: contact.id, tagId })),
          skipDuplicates: true,
        });
      }

      await tx.contactConsentRecord.create({
        data: {
          businessId: input.businessId,
          contactId: contact.id,
          consentStatus: row.optInStatus,
          source: row.optInSource || 'Bulk CSV/Excel Import',
          ipAddress: input.ipAddress || null,
          recordedByAdminId: input.adminId,
          notes: `Imported from ${input.fileName} (row ${row.rowNumber})`,
        },
      });

      importedCount++;
    }

    const duplicateCount = rejectedRows.filter(
      (r) => r.status === 'DUPLICATE_IN_FILE' || r.status === 'DUPLICATE_IN_DB',
    ).length;
    const invalidCount = rejectedRows.filter((r) => r.status === 'INVALID_PHONE').length;

    const importRecord = await tx.contactImport.create({
      data: {
        businessId: input.businessId,
        adminId: input.adminId,
        fileName: input.fileName,
        totalRows: input.rows.length,
        importedCount,
        duplicateCount,
        invalidCount,
        rejectedCount: rejectedRows.length,
        summaryJson: {
          rejectedSample: rejectedRows.slice(0, 100),
        } as unknown as Prisma.InputJsonValue,
      },
    });

    return {
      importRecord,
      importedCount,
      rejectedCount: rejectedRows.length,
      rejectedRows,
    };
  });
}

