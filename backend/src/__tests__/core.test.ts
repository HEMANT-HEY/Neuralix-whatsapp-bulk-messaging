import crypto from 'crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  maskPhoneNumber,
  verifyMetaWebhookSignature,
} from '../utils/crypto';
import { normalizePhoneNumber } from '../services/contactService';
import { createApp } from '../app';

describe('Crypto & Security Utilities', () => {
  it('encrypts and decrypts Meta access tokens with AES-256-GCM', () => {
    const token = 'EAAJZA_test_system_user_token_123456';
    const enc = encryptSecret(token);
    expect(enc.ciphertext).not.toContain(token);
    const decrypted = decryptSecret(enc.ciphertext, enc.iv, enc.authTag);
    expect(decrypted).toBe(token);
  });

  it('verifies valid and rejects invalid Meta webhook HMAC-SHA256 signatures', () => {
    const secret = 'meta-app-secret-key';
    const raw = Buffer.from(JSON.stringify({ object: 'whatsapp_business_account' }));
    const sig =
      'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');

    expect(verifyMetaWebhookSignature(raw, sig, secret)).toBe(true);
    expect(verifyMetaWebhookSignature(raw, 'sha256=deadbeef', secret)).toBe(false);
    expect(verifyMetaWebhookSignature(raw, undefined, secret)).toBe(false);
  });

  it('masks phone numbers cleanly for reporting', () => {
    expect(maskPhoneNumber('+919876543210')).toBe('+919*****3210');
  });
});

describe('Contact Phone Normalization', () => {
  it('normalizes 10-digit Indian mobile numbers to E.164', () => {
    const res = normalizePhoneNumber('9876543210', 'IN');
    expect(res.valid).toBe(true);
    expect(res.e164).toBe('+919876543210');
    expect(res.countryCode).toBe('+91');
  });

  it('rejects invalid phone numbers', () => {
    const res = normalizePhoneNumber('12345', 'IN');
    expect(res.valid).toBe(false);
    expect(res.e164).toBeNull();
  });
});

describe('Express Security & Route Protection', () => {
  const app = createApp();

  it('blocks unauthenticated access to protected dashboard routes', async () => {
    const res = await request(app).get('/api/dashboard/overview');
    expect(res.status).toBe(401);
  });

  it('blocks unauthenticated access to client workspace management', async () => {
    const res = await request(app).get('/api/clients');
    expect(res.status).toBe(401);
  });

  it('blocks state-changing protected calls missing CSRF token', async () => {
    const res = await request(app)
      .post('/api/contacts')
      .send({ fullName: 'Test', phone: '+919876543210' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CSRF_INVALID');
  });

  it('issues CSRF cookie and token from /api/auth/csrf', async () => {
    const res = await request(app).get('/api/auth/csrf');
    expect(res.status).toBe(200);
    expect(typeof res.body.csrfToken).toBe('string');
    expect(res.body.csrfToken.length).toBeGreaterThanOrEqual(32);
  });
});

