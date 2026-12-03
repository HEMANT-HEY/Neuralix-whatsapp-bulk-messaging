import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import { sha256Hex } from '../utils/crypto';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });

const prisma = new PrismaClient();

async function run() {
  const username = process.argv[2] || '8306844214';
  const admin = await prisma.admin.findUnique({ where: { username } });
  if (!admin) {
    console.error(`Admin not found for username: ${username}`);
    process.exit(1);
  }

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

  console.log('=======================================================');
  console.log('Neuralix.ai Admin Recovery Token Generated');
  console.log(`Admin: ${admin.username}`);
  console.log(`Expires At: ${expiresAt.toISOString()}`);
  console.log(`Recovery Token: ${rawToken}`);
  console.log('Use this token on the Reset Password page within 15 minutes.');
  console.log('=======================================================');
}

run()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

