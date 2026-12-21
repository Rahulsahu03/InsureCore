import crypto from 'crypto';
import { Router } from 'express';
import { recordAuditLog } from '../lib/audit';
import { paymentSandbox } from '../lib/integrations';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { idempotencyMiddleware } from '../middleware/idempotency';

const router = Router();

router.use(authenticate);

// List settlements (Finance Officer, Admin, Claims Officer)
router.get('/', requireRole('FINANCE_OFFICER', 'ADMIN', 'CLAIMS_OFFICER'), async (_req, res, next) => {
  try {
    const settlements = await prisma.settlement.findMany({
      include: {
        claim: {
          include: {
            customer: { select: { id: true, firstName: true, lastName: true, email: true } },
            policy: { select: { id: true, policyNumber: true } },
          },
        },
        payments: { orderBy: { createdAt: 'desc' } },
        approvedBy: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: settlements });
  } catch (err) {
    next(err);
  }
});

// Approve & initiate sandbox payout atomically with Idempotency-Key + row lock
router.post(
  '/:id/payout',
  requireRole('FINANCE_OFFICER', 'ADMIN'),
  idempotencyMiddleware,
  async (req, res, next) => {
    try {
      const idempotencyKey =
        req.header('idempotency-key') || `payout-${req.params.id}-${crypto.randomUUID()}`;

      const result = await prisma.$transaction(async (tx) => {
        const lockedRows = await tx.$queryRaw<
          Array<{ id: string; status: string; claimId: string; amountMinor: number; settlementRef: string }>
        >`SELECT id, status, "claimId", "amountMinor", "settlementRef" FROM "Settlement" WHERE id = ${req.params.id} FOR UPDATE`;

        if (lockedRows.length === 0) {
          throw new AppError(404, 'SETTLEMENT_NOT_FOUND', 'Settlement not found');
        }

        const locked = lockedRows[0];
        if (locked.status === 'COMPLETED' || locked.status === 'PROCESSING') {
          throw new AppError(
            409,
            'DUPLICATE_PAYOUT_BLOCKED',
            `Settlement is already ${locked.status}; duplicate payout blocked`,
          );
        }

        const existingSuccessPayment = await tx.payment.findFirst({
          where: { settlementId: locked.id, status: { in: ['SUCCEEDED', 'RECONCILED'] } },
        });
        if (existingSuccessPayment) {
          throw new AppError(409, 'PAYMENT_ALREADY_COMPLETED', 'Payout already completed');
        }

        const sandboxRes = await paymentSandbox.initiatePayout({
          settlementRef: locked.settlementRef,
          amountMinor: locked.amountMinor,
          idempotencyKey,
        });

        const payment = await tx.payment.create({
          data: {
            settlementId: locked.id,
            providerRef: sandboxRes.providerRef,
            amountMinor: locked.amountMinor,
            status: 'SUCCEEDED',
            idempotencyKey,
          },
        });

        const updatedSettlement = await tx.settlement.update({
          where: { id: locked.id },
          data: {
            status: 'COMPLETED',
            approvedById: req.user!.id,
            approvedAt: new Date(),
            completedAt: new Date(),
            version: { increment: 1 },
          },
        });

        await tx.claim.update({
          where: { id: locked.claimId },
          data: { status: 'SETTLED', settledAt: new Date(), version: { increment: 1 } },
        });

        await recordAuditLog(
          {
            actorId: req.user!.id,
            action: 'SETTLEMENT_PAYOUT_COMPLETED',
            entityType: 'Settlement',
            entityId: locked.id,
            beforeJson: { status: locked.status },
            afterJson: {
              status: 'COMPLETED',
              providerRef: sandboxRes.providerRef,
              amountMinor: locked.amountMinor,
            },
            requestId: req.requestId,
            ipAddress: req.ip,
          },
          tx,
        );

        return { settlement: updatedSettlement, payment };
      });

      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
);

// Reconcile payment
router.post('/payments/:paymentId/reconcile', requireRole('FINANCE_OFFICER', 'ADMIN'), async (req, res, next) => {
  try {
    const payment = await prisma.payment.findUnique({ where: { id: String(req.params.paymentId) } });
    if (!payment) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');

    const updated = await prisma.payment.update({
      where: { id: payment.id },
      data: { status: 'RECONCILED' },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      action: 'PAYMENT_RECONCILED',
      entityType: 'Payment',
      entityId: payment.id,
      afterJson: { status: 'RECONCILED' },
      requestId: req.requestId,
      ipAddress: req.ip,
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
