import { NextFunction, Request, Response } from 'express';
import crypto from 'crypto';
import { env } from '../config/env';

const CSRF_COOKIE = 'neuralix_csrf';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function issueCsrfCookie(req: Request, res: Response): string {
  const existing = req.cookies?.[CSRF_COOKIE];
  if (existing && typeof existing === 'string' && existing.length >= 32) {
    return existing;
  }
  const token = crypto.randomBytes(24).toString('hex');
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: 12 * 60 * 60 * 1000,
  });
  return token;
}

/**
 * Double-submit CSRF verification for state-changing authenticated browser requests.
 * Exempts Meta webhook callbacks and initial unauthenticated login/recovery routes.
 */
export function verifyCsrf(req: Request, res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const urlPath = req.originalUrl.split('?')[0];
  if (
    urlPath.startsWith('/api/webhooks/') ||
    urlPath === '/api/auth/login' ||
    urlPath === '/api/auth/forgot-password' ||
    urlPath === '/api/auth/reset-password' ||
    urlPath === '/api/auth/csrf'
  ) {
    next();
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.header('x-csrf-token');

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    res.status(403).json({ error: 'Invalid or missing CSRF token', code: 'CSRF_INVALID' });
    return;
  }

  next();
}
