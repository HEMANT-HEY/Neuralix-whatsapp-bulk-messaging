import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { decryptSecret, verifyMetaWebhookSignature } from '../utils/crypto';
import { processMetaWebhookPayload } from '../services/webhookService';
import { getDecryptedAppSecret } from '../services/whatsappService';

const router = Router();

/**
 * Meta Webhook Verification Challenge (GET /api/webhooks/meta)
 */
router.get('/meta', async (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode !== 'subscribe' || typeof token !== 'string') {
    res.status(403).send('Forbidden');
    return;
  }

  let validToken = token === env.META_WEBHOOK_VERIFY_TOKEN && env.META_WEBHOOK_VERIFY_TOKEN !== '';

  if (!validToken) {
    const accounts = await prisma.whatsAppAccount.findMany({
      where: { webhookVerifyTokenEnc: { not: null } },
      select: {
        webhookVerifyTokenEnc: true,
        webhookVerifyIv: true,
        webhookVerifyAuthTag: true,
      },
    });
    for (const acc of accounts) {
      if (acc.webhookVerifyTokenEnc && acc.webhookVerifyIv && acc.webhookVerifyAuthTag) {
        try {
          const decrypted = decryptSecret(
            acc.webhookVerifyTokenEnc,
            acc.webhookVerifyIv,
            acc.webhookVerifyAuthTag,
          );
          if (decrypted === token) {
            validToken = true;
            break;
          }
        } catch {
          // ignore corrupted token
        }
      }
    }
  }

  if (!validToken) {
    res.status(403).send('Webhook verification token mismatch');
    return;
  }

  res.status(200).send(challenge);
});

/**
 * Meta Webhook Event Receiver (POST /api/webhooks/meta)
 */
router.post('/meta', async (req, res) => {
  const rawBody: Buffer = (req as unknown as { rawBody?: Buffer }).rawBody ?? Buffer.from(JSON.stringify(req.body || {}));
  const signatureHeader = req.header('x-hub-signature-256');

  const phoneNumberId =
    req.body?.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id;
  const appSecret = await getDecryptedAppSecret(
    phoneNumberId ? String(phoneNumberId) : undefined,
  );

  let signatureValid = false;
  if (appSecret) {
    signatureValid = verifyMetaWebhookSignature(rawBody, signatureHeader, appSecret);
    if (!signatureValid) {
      res.status(401).json({ error: 'Invalid Meta webhook signature' });
      return;
    }
  }

  // Acknowledge fast to Meta and process asynchronously
  res.status(200).json({ received: true });

  try {
    await processMetaWebhookPayload(req.body || {}, signatureValid);
  } catch (err) {
    console.error('[MetaWebhook] Processing error:', (err as Error).message);
  }
});

export default router;

