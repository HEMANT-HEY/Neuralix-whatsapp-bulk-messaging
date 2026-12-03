import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AdminRole } from '@prisma/client';
import { env, getCookieOptions } from '../config/env';
import { prisma } from '../lib/prisma';

export interface AuthContext {
  adminId: string;
  businessId: string;
  username: string;
  role: AdminRole;
  mustChangePassword: boolean;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function signSessionToken(payload: AuthContext): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(env.COOKIE_NAME, token, getCookieOptions(true));
}

export function clearSessionCookie(res: Response): void {
  const opts = getCookieOptions(true);
  res.clearCookie(env.COOKIE_NAME, {
    httpOnly: opts.httpOnly,
    sameSite: opts.sameSite,
    secure: opts.secure,
    path: opts.path,
  });
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = req.cookies?.[env.COOKIE_NAME];
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const decoded = jwt.verify(token, env.JWT_SECRET) as AuthContext;
    const admin = await prisma.admin.findUnique({
      where: { id: decoded.adminId },
      select: {
        id: true,
        businessId: true,
        username: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
      },
    });

    if (!admin || !admin.isActive) {
      clearSessionCookie(res);
      res.status(401).json({ error: 'Account inactive or invalid session' });
      return;
    }

    // SUPER_ADMIN can switch between client workspaces via JWT businessId;
    // client-scoped roles are strictly locked to their own businessId.
    let activeBusinessId = admin.businessId;
    if (
      admin.role === AdminRole.SUPER_ADMIN &&
      decoded.businessId &&
      decoded.businessId !== admin.businessId
    ) {
      const targetBiz = await prisma.business.findUnique({
        where: { id: decoded.businessId },
        select: { id: true },
      });
      if (targetBiz) {
        activeBusinessId = targetBiz.id;
      }
    }

    req.auth = {
      adminId: admin.id,
      businessId: activeBusinessId,
      username: admin.username,
      role: admin.role,
      mustChangePassword: admin.mustChangePassword,
    };

    const urlPath = req.originalUrl.split('?')[0];
    const allowedWhilePasswordChangeRequired =
      urlPath === '/api/auth/me' ||
      urlPath === '/api/auth/change-password' ||
      urlPath === '/api/auth/logout' ||
      urlPath === '/api/auth/csrf';

    if (admin.mustChangePassword && !allowedWhilePasswordChangeRequired) {
      res.status(403).json({
        error: 'Password change required before accessing dashboard resources',
        code: 'MUST_CHANGE_PASSWORD',
      });
      return;
    }

    next();
  } catch {
    clearSessionCookie(res);
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export function requireRole(...roles: AdminRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.auth.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action' });
      return;
    }
    next();
  };
}
