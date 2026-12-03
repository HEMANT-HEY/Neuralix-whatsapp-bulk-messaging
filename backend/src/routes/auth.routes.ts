import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import argon2 from 'argon2';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signSessionToken,
} from '../middleware/auth';
import { issueCsrfCookie } from '../middleware/csrf';
import { logAudit } from '../services/auditService';
import { sha256Hex } from '../utils/crypto';
import { sendAdminRecoveryEmail } from '../services/notificationService';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes and try again.' },
});

const loginSchema = z.object({
  username: z.string().trim().min(3, 'Username or mobile is required'),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .regex(/[A-Z]/, 'New password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'New password must contain at least one number'),
});

const forgotSchema = z.object({
  username: z.string().trim().min(3, 'Username or mobile is required'),
});

const resetSchema = z.object({
  username: z.string().trim().min(3),
  token: z.string().trim().min(16),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
});

router.get('/csrf', (req, res) => {
  const csrfToken = issueCsrfCookie(req, res);
  res.json({ csrfToken });
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);

    const admin = await prisma.admin.findFirst({
      where: {
        OR: [{ username: parsed.username }, { mobile: parsed.username }],
      },
      include: { business: true },
    });

    if (!admin || !admin.isActive) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    if (admin.lockedUntil && admin.lockedUntil > new Date()) {
      const waitMins = Math.ceil((admin.lockedUntil.getTime() - Date.now()) / 60000);
      res.status(423).json({
        error: `Account temporarily locked due to failed attempts. Try again in ${waitMins} minute(s).`,
      });
      return;
    }

    const valid = await argon2.verify(admin.passwordHash, parsed.password);
    if (!valid) {
      const attempts = admin.failedLoginAttempts + 1;
      const shouldLock = attempts >= 5;
      await prisma.admin.update({
        where: { id: admin.id },
        data: {
          failedLoginAttempts: attempts,
          lockedUntil: shouldLock ? new Date(Date.now() + 15 * 60 * 1000) : null,
        },
      });
      await logAudit({
        businessId: admin.businessId,
        adminId: admin.id,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'Admin',
        entityId: admin.id,
        metadata: { attempts, locked: shouldLock },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    await prisma.admin.update({
      where: { id: admin.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    const token = signSessionToken({
      adminId: admin.id,
      businessId: admin.businessId,
      username: admin.username,
      role: admin.role,
      mustChangePassword: admin.mustChangePassword,
    });

    setSessionCookie(res, token);
    const csrfToken = issueCsrfCookie(req, res);

    await logAudit({
      businessId: admin.businessId,
      adminId: admin.id,
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'Admin',
      entityId: admin.id,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.json({
      csrfToken,
      admin: {
        id: admin.id,
        username: admin.username,
        mobile: admin.mobile,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
        mustChangePassword: admin.mustChangePassword,
        businessId: admin.businessId,
        businessName: admin.business.name,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', requireAuth, async (req, res) => {
  if (req.auth) {
    await logAudit({
      businessId: req.auth.businessId,
      adminId: req.auth.adminId,
      action: 'AUTH_LOGOUT',
      entityType: 'Admin',
      entityId: req.auth.adminId,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
  }
  clearSessionCookie(res);
  res.json({ success: true });
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const [admin, activeBusiness, businesses] = await Promise.all([
      prisma.admin.findUnique({
        where: { id: req.auth!.adminId },
        include: { business: true },
      }),
      prisma.business.findUnique({
        where: { id: req.auth!.businessId },
      }),
      req.auth!.role === 'SUPER_ADMIN'
        ? prisma.business.findMany({
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              name: true,
              currency: true,
              walletBalance: true,
              whatsappAccounts: {
                take: 1,
                orderBy: { updatedAt: 'desc' },
                select: { status: true, displayPhoneNumber: true },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    if (!admin) {
      res.status(401).json({ error: 'Session invalid' });
      return;
    }
    const biz = activeBusiness || admin.business;
    const csrfToken = issueCsrfCookie(req, res);
    res.json({
      csrfToken,
      admin: {
        id: admin.id,
        username: admin.username,
        mobile: admin.mobile,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
        mustChangePassword: admin.mustChangePassword,
        lastLoginAt: admin.lastLoginAt,
        businessId: biz.id,
        businessName: biz.name,
        walletBalance: Number(biz.walletBalance),
        currency: biz.currency,
      },
      clients: businesses.map((b) => ({
        id: b.id,
        name: b.name,
        currency: b.currency,
        walletBalance: Number(b.walletBalance),
        whatsappStatus: b.whatsappAccounts[0]?.status || 'DISCONNECTED',
        displayPhoneNumber: b.whatsappAccounts[0]?.displayPhoneNumber || null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const parsed = changePasswordSchema.parse(req.body);
    const admin = await prisma.admin.findUnique({
      where: { id: req.auth!.adminId },
    });
    if (!admin) {
      res.status(404).json({ error: 'Admin account not found' });
      return;
    }

    const currentValid = await argon2.verify(admin.passwordHash, parsed.currentPassword);
    if (!currentValid) {
      res.status(400).json({ error: 'Current password is incorrect' });
      return;
    }

    if (parsed.currentPassword === parsed.newPassword) {
      res.status(400).json({ error: 'New password must differ from your current password' });
      return;
    }

    const newHash = await argon2.hash(parsed.newPassword, { type: argon2.argon2id });
    const updated = await prisma.admin.update({
      where: { id: admin.id },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
      },
    });

    const newToken = signSessionToken({
      adminId: updated.id,
      businessId: req.auth!.businessId,
      username: updated.username,
      role: updated.role,
      mustChangePassword: false,
    });
    setSessionCookie(res, newToken);

    await logAudit({
      businessId: updated.businessId,
      adminId: updated.id,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'Admin',
      entityId: updated.id,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.json({ success: true, mustChangePassword: false });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', loginLimiter, async (req, res, next) => {
  try {
    const parsed = forgotSchema.parse(req.body);
    const admin = await prisma.admin.findFirst({
      where: {
        OR: [{ username: parsed.username }, { mobile: parsed.username }],
      },
    });

    if (admin && admin.isActive) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

      await prisma.admin.update({
        where: { id: admin.id },
        data: {
          resetTokenHash: tokenHash,
          resetTokenExpiresAt: expiresAt,
        },
      });

      let emailed = false;
      if (admin.email) {
        try {
          emailed = await sendAdminRecoveryEmail(admin.email, rawToken);
        } catch (mailErr) {
          console.warn('[Auth] Recovery email dispatch failed:', (mailErr as Error).message);
        }
      }

      await logAudit({
        businessId: admin.businessId,
        adminId: admin.id,
        action: 'AUTH_RECOVERY_REQUESTED',
        entityType: 'Admin',
        entityId: admin.id,
        metadata: { emailed },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });
    }

    res.json({
      success: true,
      message:
        'If the admin account exists, recovery instructions have been dispatched to the configured recovery email. If SMTP is not configured, run `npm run admin:recovery` on the backend host to generate an out-of-band token.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', loginLimiter, async (req, res, next) => {
  try {
    const parsed = resetSchema.parse(req.body);
    const admin = await prisma.admin.findFirst({
      where: {
        OR: [{ username: parsed.username }, { mobile: parsed.username }],
      },
    });

    if (
      !admin ||
      !admin.resetTokenHash ||
      !admin.resetTokenExpiresAt ||
      admin.resetTokenExpiresAt < new Date()
    ) {
      res.status(400).json({ error: 'Invalid or expired recovery token' });
      return;
    }

    const incomingHash = sha256Hex(parsed.token);
    const valid = crypto.timingSafeEqual(
      Buffer.from(incomingHash, 'hex'),
      Buffer.from(admin.resetTokenHash, 'hex'),
    );

    if (!valid) {
      res.status(400).json({ error: 'Invalid or expired recovery token' });
      return;
    }

    const newHash = await argon2.hash(parsed.newPassword, { type: argon2.argon2id });
    await prisma.admin.update({
      where: { id: admin.id },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
      },
    });

    await logAudit({
      businessId: admin.businessId,
      adminId: admin.id,
      action: 'AUTH_PASSWORD_RESET',
      entityType: 'Admin',
      entityId: admin.id,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.json({ success: true, message: 'Password has been reset. You may now sign in.' });
  } catch (err) {
    next(err);
  }
});

export default router;

