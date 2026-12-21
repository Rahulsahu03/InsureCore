import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from './errorHandler';

export async function idempotencyMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const key = req.header('idempotency-key');
  if (!key) {
    next();
    return;
  }

  const actorId = req.user?.id || 'anonymous';
  const existing = await prisma.idempotencyKey.findUnique({ where: { key } });
  if (existing) {
    if (existing.route !== req.originalUrl || existing.actorId !== actorId) {
      next(new AppError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key reused for different request'));
      return;
    }
    res.status(existing.responseCode).json(existing.responseBody);
    return;
  }

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.statusCode >= 200 && res.statusCode < 500) {
      prisma.idempotencyKey
        .create({
          data: {
            key,
            route: req.originalUrl,
            actorId,
            responseCode: res.statusCode,
            responseBody: body as Prisma.InputJsonValue,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        })
        .catch(() => {});
    }
    return originalJson(body);
  }) as Response['json'];

  next();
}
