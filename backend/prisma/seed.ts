import dotenv from 'dotenv';
import path from 'path';
import { prisma } from '../src/lib/prisma';
import { ensureInitialSeed } from '../src/services/seedService';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });

ensureInitialSeed(true)
  .then(() => {
    console.log('Seed completed successfully.');
  })
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
