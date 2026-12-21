import crypto from 'crypto';
import { ClaimStatus } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { createClaimSchema, isValidClaimTransition, ClaimStatus as SharedClaimStatus } from '@insurecore/shared';
import { recordAuditLog } from '../lib/audit';
import { messagingSandbox } from '../lib/integrations';
import { prisma } from '../lib/prisma';
import { evaluateClaimWithEngine } from '../lib/pythonClient';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { idempotencyMiddleware } from '../middleware/idempotency';

const router = Router();

router.use(authenticate);

// List claims with RBAC scoping
router.get('/', async (req, res, next) => {
  try {
    let where: Record<string, unknown> = {};
    if (req.user!.role === 'POLICYHOLDER') {
      const cust = await prisma.customer.findUnique({ where: { userId: req.user!.id } });
      where = { customerId: cust?.id ?? 'none' };
    } else if (req.user!.role === 'AGENT') {
      where = { customer: { assignedAgentId: req.user!.id } };
    } else if (req.user!.role === 'CLAIMS_OFFICER') {
      // Claims officers see claims assigned to them OR unassigned submitted/completeness_check claims
      where = {
        OR: [
          { assignments: { some: { officerId: req.user!.id, isActive: true } } },
          { status: { in: ['SUBMITTED', 'COMPLETENESS_CHECK'] } },
        ],
      };
    }

    const claims = await prisma.claim.findMany({
      where,
      include: {
        policy: { select: { id: true, policyNumber: true, status: true, product: true } },
        customer: { select: { id: true, firstName: true, lastName: true, email: true } },
        settlement: true,
        assignments: {
          where: { isActive: true },
          include: { officer: { select: { id: true, firstName: true, lastName: true } } },
        },
        _count: { select: { evidence: true, appeals: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: claims });
  } catch (err) {
    next(err);
  }
});

// Get single claim with full details & audit timeline
router.get('/:id', async (req, res, next) => {
  try {
    const claim = await prisma.claim.findUnique({
      where: { id: String(req.params.id) },
      include: {
        policy: {
          include: {
            product: { include: { exclusions: true } },
            versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
          },
        },
        customer: true,
        evidence: { include: { document: true } },
        assignments: {
          include: { officer: { select: { id: true, firstName: true, lastName: true, email: true } } },
        },
        assessments: {
          include: { assessor: { select: { id: true, firstName: true, lastName: true } } },
          orderBy: { createdAt: 'desc' },
        },
        decisions: {
          include: { decidedBy: { select: { id: true, firstName: true, lastName: true } } },
          orderBy: { createdAt: 'desc' },
        },
        appeals: { orderBy: { createdAt: 'desc' } },
        settlement: { include: { payments: true } },
      },
    });
    if (!claim) throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found');

    if (req.user!.role === 'POLICYHOLDER' && claim.customer.userId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only view your own claims');
    }
    if (req.user!.role === 'AGENT' && claim.customer.assignedAgentId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only view claims for assigned customers');
    }

    const auditLogs = await prisma.auditLog.findMany({
      where: { entityType: 'Claim', entityId: claim.id },
      include: { actor: { select: { firstName: true, lastName: true, role: { select: { name: true } } } } },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: { ...claim, auditTimeline: auditLogs } });
  } catch (err) {
    next(err);
  }
});

// Submit a new claim
router.post('/', requireRole('POLICYHOLDER', 'AGENT', 'ADMIN'), async (req, res, next) => {
  try {
    const input = createClaimSchema.parse(req.body);
    const policy = await prisma.policy.findUnique({
      where: { id: input.policyId },
      include: {
        customer: true,
        product: { include: { exclusions: true } },
        versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
      },
    });
    if (!policy) throw new AppError(404, 'POLICY_NOT_FOUND', 'Policy not found');

    if (req.user!.role === 'POLICYHOLDER' && policy.customer.userId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Cannot file a claim on another customer policy');
    }
    if (policy.status !== 'ACTIVE') {
      throw new AppError(400, 'POLICY_NOT_ACTIVE', `Policy status is ${policy.status}; must be ACTIVE`);
    }

    const incidentDate = new Date(input.incidentDate);
    if (incidentDate < policy.effectiveDate || incidentDate > policy.expiryDate) {
      throw new AppError(
        400,
        'INCIDENT_OUTSIDE_COVERAGE_PERIOD',
        'Incident date falls outside the policy effective and expiry dates',
      );
    }

    const latestVersion = policy.versions[0];
    if (input.claimedAmountMinor > latestVersion.coverageAmountMinor) {
      throw new AppError(
        400,
        'EXCEEDS_COVERAGE_LIMIT',
        `Claimed amount exceeds policy coverage limit (${latestVersion.coverageAmountMinor} minor units)`,
      );
    }

    // Advisory Python evaluation
    const advisory = await evaluateClaimWithEngine({
      claim_number: 'PENDING',
      policy_effective_date: policy.effectiveDate.toISOString().slice(0, 10),
      policy_expiry_date: policy.expiryDate.toISOString().slice(0, 10),
      incident_date: incidentDate.toISOString().slice(0, 10),
      policy_status: policy.status,
      coverage_limit_minor: latestVersion.coverageAmountMinor,
      deductible_minor: latestVersion.deductibleMinor,
      claimed_amount_minor: input.claimedAmountMinor,
      claim_category: input.category,
      policy_exclusions: policy.product.exclusions.map((e) => e.title),
      prior_approved_claims_minor: 0,
    });

    const claimNumber = `CLM-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const claim = await prisma.$transaction(async (tx) => {
      const created = await tx.claim.create({
        data: {
          claimNumber,
          policyId: policy.id,
          customerId: policy.customerId,
          status: 'SUBMITTED',
          incidentDate,
          category: input.category,
          description: input.description,
          claimedAmountMinor: input.claimedAmountMinor,
          deductibleAppliedMinor: latestVersion.deductibleMinor,
          submittedAt: new Date(),
        },
      });

      await recordAuditLog(
        {
          actorId: req.user!.id,
          action: 'CLAIM_SUBMITTED',
          entityType: 'Claim',
          entityId: created.id,
          afterJson: {
            claimNumber,
            claimedAmountMinor: created.claimedAmountMinor,
            advisory,
          },
          requestId: req.requestId,
          ipAddress: req.ip,
        },
        tx,
      );

      return created;
    });

    await messagingSandbox.sendEmail(
      policy.customer.email,
      `Claim ${claimNumber} Submitted`,
      `Your claim ${claimNumber} has been submitted for review.`,
    );

    res.status(201).json({ success: true, data: claim });
  } catch (err) {
    next(err);
  }
});

// Completeness check + auto/manual assign
router.post('/:id/completeness', requireRole('CLAIMS_OFFICER', 'ADMIN'), async (req, res, next) => {
  try {
    const { passed, officerId } = z
      .object({ passed: z.boolean(), officerId: z.string().optional() })
      .parse(req.body);

    const claim = await prisma.claim.findUnique({
      where: { id: String(req.params.id) },
      include: { evidence: true },
    });
    if (!claim) throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found');

    const targetStatus: ClaimStatus = passed ? 'ASSIGNED' : 'COMPLETENESS_CHECK';
    const assignee = officerId || req.user!.id;

    const updated = await prisma.$transaction(async (tx) => {
      const c = await tx.claim.update({
        where: { id: claim.id },
        data: {
          completenessPassed: passed,
          status: targetStatus,
          version: { increment: 1 },
        },
      });

      if (passed) {
        await tx.claimAssignment.updateMany({
          where: { claimId: claim.id, isActive: true },
          data: { isActive: false },
        });
        await tx.claimAssignment.create({
          data: { claimId: claim.id, officerId: assignee, isActive: true },
        });
      }

      await recordAuditLog(
        {
          actorId: req.user!.id,
          action: 'CLAIM_COMPLETENESS_CHECK',
          entityType: 'Claim',
          entityId: claim.id,
          afterJson: { passed, targetStatus, assignee },
          requestId: req.requestId,
          ipAddress: req.ip,
        },
        tx,
      );

      return c;
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// Transition claim to UNDER_REVIEW and record Assessment
const assessmentSchema = z.object({
  recommendedAmountMinor: z.number().int().nonnegative(),
  deductibleMinor: z.number().int().nonnegative(),
  coverageVerified: z.boolean(),
  exclusionCheckPassed: z.boolean(),
  notes: z.string().min(5).max(2000),
});

router.post('/:id/assess', requireRole('CLAIMS_OFFICER', 'ADMIN'), async (req, res, next) => {
  try {
    const body = assessmentSchema.parse(req.body);
    const claim = await prisma.claim.findUnique({ where: { id: String(req.params.id) } });
    if (!claim) throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found');

    if (
      claim.status === 'APPROVED' ||
      claim.status === 'SETTLEMENT_PENDING' ||
      claim.status === 'SETTLED'
    ) {
      throw new AppError(409, 'CLAIM_ALREADY_DECIDED', 'Cannot assess an already approved/settled claim');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.claimAssessment.create({
        data: {
          claimId: claim.id,
          assessorId: req.user!.id,
          ...body,
        },
      });

      const c = await tx.claim.update({
        where: { id: claim.id },
        data: { status: 'ASSESSMENT', version: { increment: 1 } },
      });

      await recordAuditLog(
        {
          actorId: req.user!.id,
          action: 'CLAIM_ASSESSED',
          entityType: 'Claim',
          entityId: claim.id,
          afterJson: body,
          requestId: req.requestId,
          ipAddress: req.ip,
        },
        tx,
      );

      return c;
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// CRITICAL CAPSTONE ENDPOINT: Atomic Claim Approval (prevents double approval & double settlement)
const approveClaimSchema = z.object({
  approvedAmountMinor: z.number().int().positive(),
  reason: z.string().min(5).max(1000),
});

router.post(
  '/:id/approve',
  requireRole('CLAIMS_OFFICER', 'ADMIN'),
  idempotencyMiddleware,
  async (req, res, next) => {
    try {
      const body = approveClaimSchema.parse(req.body);
      const idempotencyKey =
        req.header('idempotency-key') || `auto-settle-${req.params.id}-${crypto.randomUUID()}`;

      const result = await prisma.$transaction(async (tx) => {
        // Pessimistic row-level lock in PostgreSQL
        const lockedRows = await tx.$queryRaw<
          Array<{ id: string; status: string; policyId: string; claimedAmountMinor: number }>
        >`SELECT id, status, "policyId", "claimedAmountMinor" FROM "Claim" WHERE id = ${req.params.id} FOR UPDATE`;

        if (lockedRows.length === 0) {
          throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found');
        }

        const locked = lockedRows[0];
        if (
          locked.status === 'APPROVED' ||
          locked.status === 'SETTLEMENT_PENDING' ||
          locked.status === 'SETTLED'
        ) {
          throw new AppError(
            409,
            'CLAIM_ALREADY_APPROVED',
            'Claim has already been approved or settled; duplicate approval blocked',
          );
        }

        if (!isValidClaimTransition(locked.status as SharedClaimStatus, SharedClaimStatus.APPROVED) &&
            locked.status !== 'APPEALED' &&
            locked.status !== 'UNDER_REVIEW' &&
            locked.status !== 'ASSESSMENT') {
          throw new AppError(
            400,
            'INVALID_STATE_TRANSITION',
            `Cannot approve claim from status ${locked.status}`,
          );
        }

        const existingSettlement = await tx.settlement.findUnique({
          where: { claimId: locked.id },
        });
        if (existingSettlement) {
          throw new AppError(
            409,
            'DUPLICATE_SETTLEMENT_BLOCKED',
            'A settlement already exists for this claim',
          );
        }

        const policy = await tx.policy.findUnique({
          where: { id: locked.policyId },
          include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
        });
        if (!policy || policy.status !== 'ACTIVE') {
          throw new AppError(400, 'POLICY_INACTIVE', 'Policy is not active');
        }
        const latestVer = policy.versions[0];
        if (body.approvedAmountMinor > latestVer.coverageAmountMinor) {
          throw new AppError(400, 'EXCEEDS_COVERAGE_LIMIT', 'Approved amount exceeds coverage limit');
        }

        const updatedClaim = await tx.claim.update({
          where: { id: locked.id },
          data: {
            status: 'SETTLEMENT_PENDING',
            approvedAmountMinor: body.approvedAmountMinor,
            version: { increment: 1 },
          },
        });

        await tx.claimDecision.create({
          data: {
            claimId: locked.id,
            decidedById: req.user!.id,
            decision: 'APPROVED',
            reason: body.reason,
            approvedMinor: body.approvedAmountMinor,
          },
        });

        const settlementRef = `STL-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const settlement = await tx.settlement.create({
          data: {
            claimId: locked.id,
            settlementRef,
            amountMinor: body.approvedAmountMinor,
            status: 'PENDING',
            idempotencyKey,
          },
        });

        await recordAuditLog(
          {
            actorId: req.user!.id,
            action: 'CLAIM_APPROVED_ATOMIC',
            entityType: 'Claim',
            entityId: locked.id,
            beforeJson: { status: locked.status },
            afterJson: {
              status: 'SETTLEMENT_PENDING',
              approvedAmountMinor: body.approvedAmountMinor,
              settlementId: settlement.id,
            },
            requestId: req.requestId,
            ipAddress: req.ip,
          },
          tx,
        );

        return { claim: updatedClaim, settlement };
      });

      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
);

// Reject claim
router.post('/:id/reject', requireRole('CLAIMS_OFFICER', 'ADMIN'), async (req, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().min(5).max(1000) }).parse(req.body);
    const claim = await prisma.claim.findUnique({ where: { id: String(req.params.id) } });
    if (!claim) throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found');

    if (claim.status === 'SETTLED' || claim.status === 'SETTLEMENT_PENDING') {
      throw new AppError(409, 'INVALID_STATE_TRANSITION', 'Cannot reject a claim in settlement');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const c = await tx.claim.update({
        where: { id: claim.id },
        data: { status: 'REJECTED', version: { increment: 1 } },
      });
      await tx.claimDecision.create({
        data: {
          claimId: claim.id,
          decidedById: req.user!.id,
          decision: 'REJECTED',
          reason,
        },
      });
      await recordAuditLog(
        {
          actorId: req.user!.id,
          action: 'CLAIM_REJECTED',
          entityType: 'Claim',
          entityId: claim.id,
          beforeJson: { status: claim.status },
          afterJson: { status: 'REJECTED', reason },
          requestId: req.requestId,
          ipAddress: req.ip,
        },
        tx,
      );
      return c;
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// Submit appeal (Policyholder)
router.post('/:id/appeals', requireRole('POLICYHOLDER', 'AGENT', 'ADMIN'), async (req, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().min(10).max(2000) }).parse(req.body);
    const claim = await prisma.claim.findUnique({
      where: { id: String(req.params.id) },
      include: { customer: true },
    });
    if (!claim) throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found');
    if (req.user!.role === 'POLICYHOLDER' && claim.customer.userId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only appeal your own claims');
    }
    if (claim.status !== 'REJECTED') {
      throw new AppError(400, 'APPEAL_NOT_ALLOWED', 'Only REJECTED claims can be appealed');
    }

    const appeal = await prisma.$transaction(async (tx) => {
      const created = await tx.appeal.create({
        data: { claimId: claim.id, reason, status: 'PENDING' },
      });
      await tx.claim.update({
        where: { id: claim.id },
        data: { status: 'APPEALED', version: { increment: 1 } },
      });
      await recordAuditLog(
        {
          actorId: req.user!.id,
          action: 'CLAIM_APPEALED',
          entityType: 'Claim',
          entityId: claim.id,
          afterJson: { appealId: created.id, reason },
          requestId: req.requestId,
          ipAddress: req.ip,
        },
        tx,
      );
      return created;
    });

    res.status(201).json({ success: true, data: appeal });
  } catch (err) {
    next(err);
  }
});

// Review appeal (Claims Officer)
router.post('/:id/appeals/:appealId/review', requireRole('CLAIMS_OFFICER', 'ADMIN'), async (req, res, next) => {
  try {
    const { status, reviewNotes } = z
      .object({ status: z.enum(['UPHELD', 'OVERTURNED']), reviewNotes: z.string().min(5).max(1000) })
      .parse(req.body);

    const appeal = await prisma.appeal.findUnique({ where: { id: String(req.params.appealId) } });
    if (!appeal || appeal.claimId !== req.params.id) {
      throw new AppError(404, 'APPEAL_NOT_FOUND', 'Appeal not found');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const a = await tx.appeal.update({
        where: { id: appeal.id },
        data: {
          status,
          reviewedById: req.user!.id,
          reviewNotes,
          reviewedAt: new Date(),
        },
      });

      await tx.claim.update({
        where: { id: appeal.claimId },
        data: {
          status: status === 'OVERTURNED' ? 'UNDER_REVIEW' : 'REJECTED',
          version: { increment: 1 },
        },
      });

      await recordAuditLog(
        {
          actorId: req.user!.id,
          action: `APPEAL_${status}`,
          entityType: 'Claim',
          entityId: appeal.claimId,
          afterJson: { appealId: appeal.id, status, reviewNotes },
          requestId: req.requestId,
          ipAddress: req.ip,
        },
        tx,
      );

      return a;
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
