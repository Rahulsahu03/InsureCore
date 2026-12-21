import { Router } from 'express';
import { z } from 'zod';
import { recordAuditLog } from '../lib/audit';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    let where: Record<string, unknown> = {};
    if (req.user!.role === 'POLICYHOLDER') {
      const cust = await prisma.customer.findUnique({ where: { userId: req.user!.id } });
      where = { customerId: cust?.id ?? 'none' };
    } else if (req.user!.role === 'AGENT') {
      where = { customer: { assignedAgentId: req.user!.id } };
    }

    const policies = await prisma.policy.findMany({
      where,
      include: {
        product: true,
        customer: { select: { id: true, firstName: true, lastName: true, email: true } },
        versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
        _count: { select: { claims: true, endorsements: true, renewals: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: policies });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const policy = await prisma.policy.findUnique({
      where: { id: String(req.params.id) },
      include: {
        product: { include: { exclusions: true } },
        customer: true,
        versions: { include: { coverage: true }, orderBy: { versionNumber: 'desc' } },
        insuredParties: true,
        premiums: { orderBy: { createdAt: 'desc' } },
        endorsements: { orderBy: { createdAt: 'desc' } },
        renewals: { orderBy: { createdAt: 'desc' } },
        claims: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!policy) throw new AppError(404, 'POLICY_NOT_FOUND', 'Policy not found');

    if (req.user!.role === 'POLICYHOLDER' && policy.customer.userId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only view your own policies');
    }
    if (req.user!.role === 'AGENT' && policy.customer.assignedAgentId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only view policies for assigned customers');
    }

    res.json({ success: true, data: policy });
  } catch (err) {
    next(err);
  }
});

// Request Endorsement
const endorsementSchema = z.object({
  type: z.string().min(3).max(80),
  description: z.string().min(5).max(1000),
  newCoverageMinor: z.number().int().positive().optional(),
  newDeductibleMinor: z.number().int().nonnegative().optional(),
});

router.post('/:id/endorsements', requireRole('POLICYHOLDER', 'AGENT', 'ADMIN'), async (req, res, next) => {
  try {
    const body = endorsementSchema.parse(req.body);
    const policy = await prisma.policy.findUnique({
      where: { id: String(req.params.id) },
      include: { customer: true, versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
    });
    if (!policy) throw new AppError(404, 'POLICY_NOT_FOUND', 'Policy not found');
    if (policy.status !== 'ACTIVE') {
      throw new AppError(400, 'POLICY_NOT_ACTIVE', 'Endorsements require an ACTIVE policy');
    }
    if (req.user!.role === 'POLICYHOLDER' && policy.customer.userId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Cannot endorse another customer policy');
    }

    const latestVersion = policy.versions[0];
    const coverageDelta = body.newCoverageMinor
      ? body.newCoverageMinor - latestVersion.coverageAmountMinor
      : 0;
    const premiumDeltaMinor = Math.round((coverageDelta / 100000) * 325);

    const endorsement = await prisma.endorsement.create({
      data: {
        policyId: policy.id,
        requestedById: req.user!.id,
        type: body.type,
        description: body.description,
        newCoverageMinor: body.newCoverageMinor,
        newDeductibleMinor: body.newDeductibleMinor,
        premiumDeltaMinor,
      },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      action: 'ENDORSEMENT_REQUESTED',
      entityType: 'Endorsement',
      entityId: endorsement.id,
      afterJson: endorsement,
      requestId: req.requestId,
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: endorsement });
  } catch (err) {
    next(err);
  }
});

// Approve Endorsement (creates NEW PolicyVersion without overwriting historical versions)
const reviewEndorsementSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reviewNotes: z.string().min(3).max(500),
});

router.post(
  '/:id/endorsements/:endorsementId/review',
  requireRole('UNDERWRITER', 'AGENT', 'ADMIN'),
  async (req, res, next) => {
    try {
      const body = reviewEndorsementSchema.parse(req.body);
      const endorsement = await prisma.endorsement.findUnique({
        where: { id: String(req.params.endorsementId) },
      });
      if (!endorsement || endorsement.policyId !== req.params.id) {
        throw new AppError(404, 'ENDORSEMENT_NOT_FOUND', 'Endorsement not found');
      }
      if (endorsement.status !== 'PENDING') {
        throw new AppError(400, 'ALREADY_REVIEWED', 'Endorsement already reviewed');
      }

      const result = await prisma.$transaction(async (tx) => {
        const updatedEndorsement = await tx.endorsement.update({
          where: { id: endorsement.id },
          data: {
            status: body.decision,
            reviewedById: req.user!.id,
            reviewNotes: body.reviewNotes,
            reviewedAt: new Date(),
          },
        });

        if (body.decision === 'APPROVED') {
          const policy = await tx.policy.findUnique({
            where: { id: endorsement.policyId },
            include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
          });
          const latest = policy!.versions[0];
          const nextVersionNum = policy!.currentVersion + 1;

          await tx.policyVersion.create({
            data: {
              policyId: policy!.id,
              versionNumber: nextVersionNum,
              coverageId: latest.coverageId,
              coverageAmountMinor: endorsement.newCoverageMinor ?? latest.coverageAmountMinor,
              deductibleMinor: endorsement.newDeductibleMinor ?? latest.deductibleMinor,
              premiumMinor: Math.max(100, latest.premiumMinor + endorsement.premiumDeltaMinor),
              effectiveFrom: new Date(),
              effectiveTo: policy!.expiryDate,
              changeReason: `Endorsement ${endorsement.type}: ${endorsement.description}`,
            },
          });

          await tx.policy.update({
            where: { id: policy!.id },
            data: { currentVersion: nextVersionNum, version: { increment: 1 } },
          });
        }

        await recordAuditLog(
          {
            actorId: req.user!.id,
            action: `ENDORSEMENT_${body.decision}`,
            entityType: 'Endorsement',
            entityId: endorsement.id,
            afterJson: { decision: body.decision, reviewNotes: body.reviewNotes },
            requestId: req.requestId,
            ipAddress: req.ip,
          },
          tx,
        );

        return updatedEndorsement;
      });

      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
);

// Renew Policy
router.post('/:id/renew', requireRole('POLICYHOLDER', 'AGENT', 'ADMIN'), async (req, res, next) => {
  try {
    const policy = await prisma.policy.findUnique({
      where: { id: String(req.params.id) },
      include: { customer: true, versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
    });
    if (!policy) throw new AppError(404, 'POLICY_NOT_FOUND', 'Policy not found');
    if (req.user!.role === 'POLICYHOLDER' && policy.customer.userId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Cannot renew another customer policy');
    }

    const latest = policy.versions[0];
    const newEffective = new Date(policy.expiryDate);
    const newExpiry = new Date(policy.expiryDate);
    newExpiry.setFullYear(newExpiry.getFullYear() + 1);

    const renewal = await prisma.$transaction(async (tx) => {
      const r = await tx.renewal.create({
        data: {
          policyId: policy.id,
          newEffectiveDate: newEffective,
          newExpiryDate: newExpiry,
          newPremiumMinor: latest.premiumMinor,
          status: 'COMPLETED',
          reviewedById: req.user!.id,
        },
      });

      const nextVer = policy.currentVersion + 1;
      await tx.policyVersion.create({
        data: {
          policyId: policy.id,
          versionNumber: nextVer,
          coverageId: latest.coverageId,
          coverageAmountMinor: latest.coverageAmountMinor,
          deductibleMinor: latest.deductibleMinor,
          premiumMinor: latest.premiumMinor,
          effectiveFrom: newEffective,
          effectiveTo: newExpiry,
          changeReason: 'Annual policy renewal',
        },
      });

      await tx.policy.update({
        where: { id: policy.id },
        data: {
          status: 'ACTIVE',
          expiryDate: newExpiry,
          currentVersion: nextVer,
          version: { increment: 1 },
        },
      });

      await recordAuditLog(
        {
          actorId: req.user!.id,
          action: 'POLICY_RENEWED',
          entityType: 'Policy',
          entityId: policy.id,
          afterJson: { newExpiryDate: newExpiry, renewalId: r.id },
          requestId: req.requestId,
          ipAddress: req.ip,
        },
        tx,
      );

      return r;
    });

    res.status(201).json({ success: true, data: renewal });
  } catch (err) {
    next(err);
  }
});

export default router;
