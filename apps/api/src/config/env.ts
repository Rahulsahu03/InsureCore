import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.API_PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'insurecore_dev_access_secret_change_in_prod_32chars',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'insurecore_dev_refresh_secret_change_in_prod_32chars',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  pythonEngineUrl: process.env.PYTHON_ENGINE_URL || 'http://localhost:8000',
  pythonEngineApiKey: process.env.PYTHON_ENGINE_API_KEY || 'insurecore_internal_engine_key_dev',
  pythonEngineTimeoutMs: Number(process.env.PYTHON_ENGINE_TIMEOUT_MS || 5000),
  localStorageDir: path.resolve(process.cwd(), '../../', process.env.LOCAL_STORAGE_DIR || 'storage/local-objects'),
  paymentWebhookSecret: process.env.PAYMENT_SANDBOX_WEBHOOK_SECRET || 'insurecore_payment_webhook_secret_dev',
};
