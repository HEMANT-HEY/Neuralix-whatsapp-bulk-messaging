import nodemailer from 'nodemailer';
import { env } from '../config/env';

export async function sendAdminRecoveryEmail(toEmail: string, token: string): Promise<boolean> {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    return false;
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });

  const resetUrl = `${env.FRONTEND_URL.replace(/\/$/, '')}/login?resetToken=${encodeURIComponent(token)}`;

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to: toEmail,
    subject: 'Neuralix.ai Admin Password Recovery',
    text: `You requested an admin password reset for Neuralix.ai.\n\nUse this recovery token within 15 minutes:\n${token}\n\nOr open: ${resetUrl}\n\nIf you did not request this, ignore this email.`,
  });

  return true;
}

