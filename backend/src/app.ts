import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { csrfGuard } from './middleware/auth';
import { errorHandler } from './utils/errors';
import { logger } from './utils/logger';
import authRoutes from './routes/auth';
import accountRoutes from './routes/account';
import catalogRoutes from './routes/catalog';
import productRoutes from './routes/products';
import cartRoutes from './routes/cart';
import orderRoutes, { manageRouter } from './routes/orders';
import paymentRoutes, { webhookRouter } from './routes/payments';
import wishlistRoutes from './routes/wishlist';
import chatRoutes, { adminChatRouter } from './routes/chat';
import adminRoutes from './routes/admin';
import { authenticate, requireRole } from './middleware/auth';
import { pool } from './db';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.clientUrl, credentials: true }));
  app.use(compression());
  app.use(express.json({ limit: '50kb' }));
  app.use(cookieParser());
  if (!env.isTest) app.use(morgan('tiny', { stream: { write: (m) => logger.info(m.trim()) } }));
  app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: env.isTest ? 100000 : 300, standardHeaders: true, legacyHeaders: false, message: { error: 'RATE_LIMIT', message: 'অনেক বেশি অনুরোধ, একটু পরে চেষ্টা করুন' } }));
  app.use('/uploads', express.static(env.uploadDir, { maxAge: '7d', immutable: true }));

  app.get('/api/health', async (_req, res) => {
    try { await pool.query('SELECT 1'); res.json({ status: 'ok' }); } catch { res.status(503).json({ status: 'db_down' }); }
  });
  app.use('/api/payments/webhook', webhookRouter);      // signature-verified, no cookie / origin check
  app.use('/api', csrfGuard);
  app.use('/api/auth', authRoutes);
  app.use('/api/me', accountRoutes);
  app.use('/api', catalogRoutes);                        // /categories /subcategories /delivery/zones /coupons/validate
  app.use('/api/products', productRoutes);
  app.use('/api/cart', cartRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/manage/orders', manageRouter);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/wishlist', wishlistRoutes);
  app.use('/api/conversations', chatRoutes);
  app.use('/api/admin/conversations', authenticate, requireRole('admin'), adminChatRouter);
  app.use('/api/admin', adminRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'NOT_FOUND', message: 'এপিআই পাওয়া যায়নি' }));
  app.use(errorHandler);
  return app;
}
