import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { connectRedis } from './lib/redis';
import { initSocket } from './lib/socket';
import { startCampaignWorker, stopCampaignWorker } from './services/campaignQueue';
import { ensureInitialSeed } from './services/seedService';
import { prisma } from './lib/prisma';

async function bootstrap() {
  try {
    await ensureInitialSeed(false);
  } catch (seedErr) {
    console.warn('[Bootstrap] Initial seed check skipped:', (seedErr as Error).message);
  }

  const app = createApp();
  const httpServer = http.createServer(app);

  initSocket(httpServer);

  const redisConnected = await connectRedis();
  if (redisConnected) {
    startCampaignWorker();
  }

  httpServer.listen(env.PORT, () => {
    console.log(`Neuralix.ai Backend listening on http://localhost:${env.PORT}`);
    console.log(`Environment: ${env.NODE_ENV} | Redis: ${redisConnected ? 'connected' : 'offline'}`);
  });

  const shutdown = async () => {
    console.log('Shutting down Neuralix.ai Backend...');
    await stopCampaignWorker();
    await prisma.$disconnect();
    httpServer.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

