import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { createQuoteSchema } from '@insurecore/shared';
import { recordAuditLog } from '../lib/audit';
import { prisma } from '../lib/prisma';
import { calculatePremiumWithEngine } from '../lib/pythonClient';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);

// Preview premium calculation (server-side via FastAPI, never trusting client prices)
router.post('/calculate', async (req, res, next) => {
  try {
    const input = createQuoteSchema.parse(req.body);
    const product = await prisma.insuranceProduct.findUnique({
      where: { id: input.productId },
      include: { coverages: true, eligibilityRules: true },
    });
    if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

    const coverage = product.coverages.find((c) => c.id === input.coverageId);
    if (!coverage) throw new AppError(404, 'COVERAGE_NOT_FOUND', 'Coverage option not found');

    const activeRuleVersion = await prisma.ruleVersion.findFirst({
      where: { isActive: true },
      orderBy: { publishedAt: 'desc' },
    });
    const ruleTag = activeRuleVersion?.versionTag || 'v2026.1.0';
    const eligRule = product.eligibilityRules[0];

    const result = await calculatePremiumWithEngine({
      product_code: product.code,
      product_type: product.type,
      base_rate_minor: product.baseRateMinor,
      coverage_multiplier: coverage.multiplier.toString(),
      coverage_amount_minor: input.coverageAmountMinor,
      deductible_minor: input.deductibleMinor,
      applicant_age: input.applicantAge,
      risk_tier: input.riskTier,
      term_months: input.termMonths,
      effective_date: input.effectiveDate.slice(0, 10),
      kyc_verified: true,
      rule_version: ruleTag,
      min_coverage_minor: product.minCoverageMinor,
      max_coverage_minor: product.maxCoverageMinor,
      min_age: eligRule?.minApplicantAge ?? 18,
      max_age: eligRule?.maxApplicantAge ?? 85,
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// List quotes with role-based record scoping
router.get('/', async (req, res, next) => {
  try {
    let where: Record<string, unknown> = {};
    if (req.user!.role === 'POLICYHOLDER') {
      const cust = await prisma.customer.findUnique({ where: { userId: req.user!.id } });
      where = { customerId: cust?.id ?? 'none' };
    } else if (req.user!.role === 'AGENT') {
      where = { customer: { assignedAgentId: req.user!.id } };
    }

    const quotes = await prisma.quote.findMany({
      where,
      include: {
        customer: { select: { id: true, firstName: true, lastName: true, email: true } },
        product: { select: { id: true, name: true, type: true, code: true } },
        coverage: { select: { id: true, name: true, limitMinor: true } },
        calculation: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: quotes });
  } catch (err) {
    next(err);
  }
});

// Create & submit quote
router.post('/', requireRole('POLICYHOLDER', 'AGENT', 'ADMIN'), async (req, res, next) => {
  try {
    const input = createQuoteSchema.parse(req.body);

    let customerId = input.customerId;
    if (req.user!.role === 'POLICYHOLDER') {
      const ownCustomer = await prisma.customer.findUnique({ where: { userId: req.user!.id } });
      if (!ownCustomer) throw new AppError(400, 'CUSTOMER_MISSING', 'Customer profile not found');
      customerId = ownCustomer.id;
    } else if (!customerId) {
      throw new AppError(400, 'CUSTOMER_REQUIRED', 'customerId is required for agent quotes');
    } else if (req.user!.role === 'AGENT') {
      const targetCustomer = await prisma.customer.findUnique({ where: { id: customerId } });
      if (!targetCustomer || targetCustomer.assignedAgentId !== req.user!.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only generate quotes for assigned customers');
      }
    }

    const product = await prisma.insuranceProduct.findUnique({
      where: { id: input.productId },
      include: { coverages: true, eligibilityRules: true },
    });
    if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    const coverage = product.coverages.find((c) => c.id === input.coverageId);
    if (!coverage) throw new AppError(404, 'COVERAGE_NOT_FOUND', 'Coverage not found');

    const activeRuleVersion = await prisma.ruleVersion.findFirst({
      where: { isActive: true },
      orderBy: { publishedAt: 'desc' },
    });
    if (!activeRuleVersion) throw new AppError(500, 'RULE_VERSION_MISSING', 'No active rule version');
    const eligRule = product.eligibilityRules[0];

    const calc = await calculatePremiumWithEngine({
      product_code: product.code,
      product_type: product.type,
      base_rate_minor: product.baseRateMinor,
      coverage_multiplier: coverage.multiplier.toString(),
      coverage_amount_minor: input.coverageAmountMinor,
      deductible_minor: input.deductibleMinor,
      applicant_age: input.applicantAge,
      risk_tier: input.riskTier,
      term_months: input.termMonths,
      effective_date: input.effectiveDate.slice(0, 10),
      kyc_verified: true,
      rule_version: activeRuleVersion.versionTag,
      min_coverage_minor: product.minCoverageMinor,
      max_coverage_minor: product.maxCoverageMinor,
      min_age: eligRule?.minApplicantAge ?? 18,
      max_age: eligRule?.maxApplicantAge ?? 85,
    });

    const quoteNumber = `QTE-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const quote = await prisma.$transaction(async (tx) => {
      const created = await tx.quote.create({
        data: {
          quoteNumber,
          customerId: customerId!,
          productId: product.id,
          coverageId: coverage.id,
          status: calc.eligible ? 'UNDER_REVIEW' : 'REJECTED',
          effectiveDate: new Date(input.effectiveDate),
          termMonths: input.termMonths,
          applicantAge: input.applicantAge,
          riskTier: input.riskTier,
          coverageAmountMinor: input.coverageAmountMinor,
          deductibleMinor: input.deductibleMinor,
          premiumMinor: calc.breakdown.total_premium_minor,
          eligible: calc.eligible,
          rejectionReason: calc.eligible ? null : calc.eligibility_reasons.join('; '),
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          calculation: {
            create: {
              ruleVersionId: activeRuleVersion.id,
              basePremiumMinor: calc.breakdown.base_premium_minor,
              coverageChargeMinor: calc.breakdown.coverage_charge_minor,
              riskAdjustmentMinor: calc.breakdown.risk_adjustment_minor,
              deductibleCreditMinor: calc.breakdown.deductible_credit_minor,
              taxMinor: calc.breakdown.tax_minor,
              totalPremiumMinor: calc.breakdown.total_premium_minor,
              explanation: calc.explanation,
              breakdownJson: calc.breakdown,
            },
          },
        },
        include: { calculation: true, product: true, coverage: true, customer: true },
      });

      await recordAuditLog(
        {
          actorId: req.user!.id,
          action: 'QUOTE_CREATED',
          entityType: 'Quote',
          entityId: created.id,
          afterJson: {
            quoteNumber: created.quoteNumber,
            premiumMinor: created.premiumMinor,
            eligible: created.eligible,
          },
          requestId: req.requestId,
          ipAddress: req.ip,
        },
        tx,
      );

      return created;
    });

    res.status(201).json({ success: true, data: quote });
  } catch (err) {
    next(err);
  }
});

// Underwriter decision (approve/reject quote)
const reviewQuoteSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  notes: z.string().min(3).max(1000),
});

router.post('/:id/review', requireRole('UNDERWRITER', 'ADMIN'), async (req, res, next) => {
  try {
    const body = reviewQuoteSchema.parse(req.body);
    const quote = await prisma.quote.findUnique({ where: { id: String(req.params.id) } });
    if (!quote) throw new AppError(404, 'QUOTE_NOT_FOUND', 'Quote not found');

    if (quote.status !== 'UNDER_REVIEW' && quote.status !== 'SUBMITTED') {
      throw new AppError(400, 'INVALID_QUOTE_STATE', `Cannot review quote in status ${quote.status}`);
    }
    if (body.decision === 'APPROVED' && !quote.eligible) {
      throw new AppError(400, 'INELIGIBLE_QUOTE', 'Cannot approve an ineligible quote');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const q = await tx.quote.update({
        where: { id: quote.id },
        data: {
          status: body.decision,
          underwriterId: req.user!.id,
          underwritingNotes: body.notes,
          rejectionReason: body.decision === 'REJECTED' ? body.notes : null,
        },
      });

      await recordAuditLog(
        {
          actorId: req.user!.id,
          action: `QUOTE_${body.decision}`,
          entityType: 'Quote',
          entityId: quote.id,
          beforeJson: { status: quote.status },
          afterJson: { status: q.status, notes: body.notes },
          requestId: req.requestId,
          ipAddress: req.ip,
        },
        tx,
      );

      return q;
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// Accept approved quote and issue policy atomically
router.post('/:id/accept', requireRole('POLICYHOLDER', 'AGENT', 'UNDERWRITER', 'ADMIN'), async (req, res, next) => {
  try {
    const quote = await prisma.quote.findUnique({
      where: { id: String(req.params.id) },
      include: { customer: true, policy: true },
    });
    if (!quote) throw new AppError(404, 'QUOTE_NOT_FOUND', 'Quote not found');
    if (quote.policy) throw new AppError(409, 'POLICY_ALREADY_ISSUED', 'Policy already issued for this quote');
    if (quote.status !== 'APPROVED') {
      throw new AppError(400, 'QUOTE_NOT_APPROVED', 'Quote must be APPROVED before policy issuance');
    }
    if (quote.expiresAt < new Date()) {
      throw new AppError(400, 'QUOTE_EXPIRED', 'Quote has expired');
    }

    if (req.user!.role === 'POLICYHOLDER' && quote.customer.userId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only accept your own quotes');
    }
    if (req.user!.role === 'AGENT' && quote.customer.assignedAgentId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only issue policies for assigned customers');
    }

    const expiryDate = new Date(quote.effectiveDate);
    expiryDate.setMonth(expiryDate.getMonth() + quote.termMonths);
    const policyNumber = `POL-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const policy = await prisma.$transaction(async (tx) => {
      await tx.quote.update({
        where: { id: quote.id },
        data: { status: 'ACCEPTED' },
      });

      const createdPolicy = await tx.policy.create({
        data: {
          policyNumber,
          quoteId: quote.id,
          customerId: quote.customerId,
          productId: quote.productId,
          status: 'ACTIVE',
          effectiveDate: quote.effectiveDate,
          expiryDate,
          currentVersion: 1,
          versions: {
            create: {
              versionNumber: 1,
              coverageId: quote.coverageId,
              coverageAmountMinor: quote.coverageAmountMinor,
              deductibleMinor: quote.deductibleMinor,
              premiumMinor: quote.premiumMinor,
              effectiveFrom: quote.effectiveDate,
              effectiveTo: expiryDate,
              changeReason: 'Initial policy issuance from approved quote',
            },
          },
          insuredParties: {
            create: {
              fullName: `${quote.customer.firstName} ${quote.customer.lastName}`,
              relationship: 'SELF',
              isPrimary: true,
            },
          },
          premiums: {
            create: {
              amountMinor: quote.premiumMinor,
              dueDate: quote.effectiveDate,
              paidAt: new Date(),
              status: 'PAID_SANDBOX',
            },
          },
        },
        include: { versions: true, insuredParties: true, premiums: true, product: true },
      });

      await recordAuditLog(
        {
          actorId: req.user!.id,
          action: 'POLICY_ISSUED',
          entityType: 'Policy',
          entityId: createdPolicy.id,
          afterJson: { policyNumber, quoteId: quote.id, premiumMinor: quote.premiumMinor },
          requestId: req.requestId,
          ipAddress: req.ip,
        },
        tx,
      );

      return createdPolicy;
    });

    res.status(201).json({ success: true, data: policy });
  } catch (err) {
    next(err);
  }
});

export default router;
