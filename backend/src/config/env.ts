import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  BACKEND_PUBLIC_URL: z
    .string()
    .default(process.env.RENDER_EXTERNAL_URL || 'http://localhost:4000'),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required')
    .default('postgresql://neuralix:neuralix_secure_password@localhost:5432/neuralix_whatsapp?schema=public'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters')
    .default('dev-only-jwt-secret-change-in-production-32chars'),
  JWT_EXPIRES_IN: z.string().default('12h'),
  COOKIE_NAME: z.string().default('neuralix_session'),
  TOKEN_ENCRYPTION_KEY: z
    .string()
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  META_GRAPH_API_VERSION: z.string().default('v21.0'),
  META_APP_ID: z.string().optional().default(''),
  META_APP_SECRET: z.string().optional().default(''),
  META_WEBHOOK_VERIFY_TOKEN: z.string().optional().default(''),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().optional().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default('no-reply@neuralix.ai'),
  FCM_PROJECT_ID: z.string().optional().default(''),
  FCM_CLIENT_EMAIL: z.string().optional().default(''),
  FCM_PRIVATE_KEY: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = env.DATABASE_URL;
}

if (env.NODE_ENV === 'production') {
  if (env.JWT_SECRET.startsWith('dev-only-')) {
    throw new Error('Production requires a strong JWT_SECRET');
  }
  if (env.TOKEN_ENCRYPTION_KEY.startsWith('0123456789abcdef')) {
    throw new Error('Production requires a unique 64-hex TOKEN_ENCRYPTION_KEY');
  }
  const hasLocalhostUrl = (val: string) =>
    /localhost|127\.0\.0\.1/i.test(val);
  if (hasLocalhostUrl(env.FRONTEND_URL)) {
    throw new Error('Production FRONTEND_URL must be your live HTTPS domain, not localhost');
  }
  if (hasLocalhostUrl(env.BACKEND_PUBLIC_URL) || !env.BACKEND_PUBLIC_URL.startsWith('https://')) {
    throw new Error('Production BACKEND_PUBLIC_URL must be a live https:// URL for Meta Webhooks');
  }
  if (hasLocalhostUrl(env.DATABASE_URL)) {
    throw new Error('Production DATABASE_URL must point to your production PostgreSQL server');
  }
}

export function getOrigin(urlString: string): string {
  try {
    return new URL(urlString).origin;
  } catch {
    return urlString;
  }
}

export function isCrossOriginDeployment(): boolean {
  return (
    env.NODE_ENV === 'production' &&
    getOrigin(env.FRONTEND_URL) !== getOrigin(env.BACKEND_PUBLIC_URL)
  );
}

export function getCookieOptions(httpOnly: boolean) {
  const crossOrigin = isCrossOriginDeployment();
  return {
    httpOnly,
    sameSite: (crossOrigin ? 'none' : 'lax') as 'none' | 'lax',
    secure: env.NODE_ENV === 'production' || crossOrigin,
    path: '/',
    maxAge: 12 * 60 * 60 * 1000,
  };
}

