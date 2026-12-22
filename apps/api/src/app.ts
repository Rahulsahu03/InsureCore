import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { isRedisAvailable } from './lib/redis';
import { csrfOriginCheck } from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import { requestIdMiddleware } from './middleware/requestId';
import adminRoutes from './routes/admin.routes';
import authRoutes from './routes/auth.routes';
import claimsRoutes from './routes/claims.routes';
import customersRoutes from './routes/customers.routes';
import documentsRoutes from './routes/documents.routes';
import policiesRoutes from './routes/policies.routes';
import productsRoutes from './routes/products.routes';
import quotesRoutes from './routes/quotes.routes';
import settlementsRoutes from './routes/settlements.routes';

const app = express();
app.set('trust proxy', 1);

app.use(requestIdMiddleware);
app.use(helmet());
app.use(
  cors({
    origin: env.corsOrigin,
    credentials: true,
  }),
);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use(csrfOriginCheck);

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

// Health & Readiness endpoints
app.get(['/health', '/api/v1/health'], (_req, res) => {
  res.json({
    status: 'ok',
    service: 'insurecore-api',
    timestamp: new Date().toISOString(),
  });
});

app.get(['/ready', '/api/v1/ready'], async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ready',
      database: 'connected',
      redis: isRedisAvailable() ? 'connected' : 'fallback',
    });
  } catch (err) {
    res.status(503).json({
      status: 'not_ready',
      database: 'disconnected',
      reason: err instanceof Error ? err.name : 'DB_ERROR',
    });
  }
});

// Versioned REST API routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/products', productsRoutes);
app.use('/api/v1/customers', customersRoutes);
app.use('/api/v1/quotes', quotesRoutes);
app.use('/api/v1/policies', policiesRoutes);
app.use('/api/v1/claims', claimsRoutes);
app.use('/api/v1/settlements', settlementsRoutes);
app.use('/api/v1/documents', documentsRoutes);
app.use('/api/v1', adminRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
      requestId: req.requestId,
    },
  });
});

app.use(errorHandler);

export default app;
