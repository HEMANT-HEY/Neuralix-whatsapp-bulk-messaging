import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env, getOrigin } from './config/env';
import { verifyCsrf } from './middleware/csrf';
import { errorHandler } from './middleware/errorHandler';
import { prisma } from './lib/prisma';
import { isRedisAvailable } from './lib/redis';

import authRoutes from './routes/auth.routes';
import dashboardRoutes from './routes/dashboard.routes';
import whatsappRoutes from './routes/whatsapp.routes';
import contactsRoutes from './routes/contacts.routes';
import templatesRoutes from './routes/templates.routes';
import campaignsRoutes from './routes/campaigns.routes';
import calculatorRoutes from './routes/calculator.routes';
import reportsRoutes from './routes/reports.routes';
import billingRoutes from './routes/billing.routes';
import settingsRoutes from './routes/settings.routes';
import webhooksRoutes from './routes/webhooks.routes';
import clientsRoutes from './routes/clients.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: getOrigin(env.FRONTEND_URL),
      credentials: true,
    }),
  );

  app.use(
    express.json({
      limit: '10mb',
      verify: (req, _res, buf) => {
        (req as unknown as { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    let dbOk = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }

    res.json({
      service: 'neuralix-whatsapp-backend',
      version: '1.0.0',
      status: dbOk ? 'ok' : 'degraded',
      database: dbOk ? 'connected' : 'disconnected',
      redis: isRedisAvailable() ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/webhooks', webhooksRoutes);
  app.use('/api', verifyCsrf);

  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/whatsapp', whatsappRoutes);
  app.use('/api/contacts', contactsRoutes);
  app.use('/api/templates', templatesRoutes);
  app.use('/api/campaigns', campaignsRoutes);
  app.use('/api/calculator', calculatorRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/billing', billingRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/clients', clientsRoutes);

  app.use(errorHandler);

  return app;
}

