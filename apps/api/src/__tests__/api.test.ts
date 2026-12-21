import request from 'supertest';
import { describe, it, expect } from 'vitest';
import { app } from '../app';
import { paymentSandbox } from '../lib/integrations';

describe('InsureCore API Core & Security', () => {
  it('GET /health returns 200 with service status', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('GET /api/v1/policies rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/v1/policies');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('POST /api/v1/auth/login validates input with Zod (400 on invalid email)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'not-an-email', password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('POST /api/v1/webhooks/payment-sandbox rejects invalid HMAC signature', async () => {
    const res = await request(app)
      .post('/api/v1/webhooks/payment-sandbox')
      .set('x-sandbox-signature', 'bad-signature')
      .send({ eventId: 'evt_1', providerRef: 'PAY-1', eventType: 'payment.succeeded' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');
  });

  it('paymentSandbox.verifyWebhookSignature validates genuine HMAC-SHA256 signatures', () => {
    const payload = JSON.stringify({ eventId: 'evt_123', amount: 5000 });
    const sig = paymentSandbox.signWebhookPayload(payload);
    expect(paymentSandbox.verifyWebhookSignature(payload, sig)).toBe(true);
    expect(paymentSandbox.verifyWebhookSignature(payload, 'tampered')).toBe(false);
  });

  it('returns 404 JSON envelope for unknown routes without stack trace', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.stack).toBeUndefined();
  });
});
