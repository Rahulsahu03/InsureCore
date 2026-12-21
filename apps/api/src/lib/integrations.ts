import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env';
import { logger } from './logger';

/**
 * Private Local Object Storage Adapter (Sandbox)
 * Never exposes public URLs; files are streamed only after server-side authorization.
 */
export const storageProvider = {
  async putObject(storageKey: string, buffer: Buffer): Promise<{ checksumSha256: string }> {
    const targetPath = path.join(env.localStorageDir, storageKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, buffer);
    const checksumSha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    return { checksumSha256 };
  },

  async getObject(storageKey: string): Promise<Buffer> {
    const safeKey = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, '');
    const targetPath = path.join(env.localStorageDir, safeKey);
    return fs.readFile(targetPath);
  },

  async deleteObject(storageKey: string): Promise<void> {
    const safeKey = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, '');
    const targetPath = path.join(env.localStorageDir, safeKey);
    await fs.rm(targetPath, { force: true });
  },
};

/**
 * Payment Sandbox Adapter with HMAC-SHA256 webhook signature support.
 */
export const paymentSandbox = {
  signWebhookPayload(payloadString: string): string {
    return crypto
      .createHmac('sha256', env.paymentWebhookSecret)
      .update(payloadString)
      .digest('hex');
  },

  verifyWebhookSignature(payloadString: string, signatureHeader: string | undefined): boolean {
    if (!signatureHeader) return false;
    const expected = this.signWebhookPayload(payloadString);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHeader, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  },

  async initiatePayout(params: {
    settlementRef: string;
    amountMinor: number;
    idempotencyKey: string;
  }): Promise<{ providerRef: string; status: 'PROCESSING' | 'SUCCEEDED' }> {
    logger.info('Sandbox payment payout initiated', {
      settlementRef: params.settlementRef,
      amountMinor: params.amountMinor,
      provider: 'PAYMENT_SANDBOX_MOCK',
    });
    const suffix = crypto.createHash('sha1').update(params.idempotencyKey).digest('hex').slice(0, 10);
    return {
      providerRef: `PAY-SBX-${suffix.toUpperCase()}`,
      status: 'SUCCEEDED',
    };
  },
};

/**
 * Identity Verification Mock Adapter
 */
export const identityVerificationMock = {
  async verifyApplicant(params: { firstName: string; lastName: string; email: string }) {
    logger.info('Identity verification mock executed', {
      email: params.email,
      provider: 'KYC_SANDBOX_MOCK',
    });
    return {
      verified: true,
      verificationId: `KYC-SBX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      mode: 'MOCK_SANDBOX',
    };
  },
};

/**
 * Email & SMS Sandbox Adapter
 */
export const messagingSandbox = {
  async sendEmail(to: string, subject: string, body: string) {
    logger.info('Email sandbox dispatched', { to, subject, preview: body.slice(0, 80) });
    return { messageId: `EML-SBX-${crypto.randomBytes(4).toString('hex')}`, delivered: true };
  },
  async sendSms(to: string, text: string) {
    logger.info('SMS sandbox dispatched', { to, preview: text.slice(0, 60) });
    return { messageId: `SMS-SBX-${crypto.randomBytes(4).toString('hex')}`, delivered: true };
  },
};
