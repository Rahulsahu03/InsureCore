import { Router } from 'express';
import { z } from 'zod';
import { recordAuditLog } from '../lib/audit';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

// Public catalog endpoint for landing page and quote wizard
router.get('/', async (_req, res, next) => {
  try {
    const products = await prisma.insuranceProduct.findMany({
      where: { isActive: true },
      include: {
        coverages: { orderBy: { limitMinor: 'asc' } },
        exclusions: true,
      },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data: products });
  } catch (err) {
    next(err);
  }
});

router.get('/rules/versions', authenticate, async (_req, res, next) => {
  try {
    const versions = await prisma.ruleVersion.findMany({
      orderBy: { publishedAt: 'desc' },
      include: {
        ratingRules: true,
        eligibilityRules: true,
      },
    });
    res.json({ success: true, data: versions });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const product = await prisma.insuranceProduct.findUnique({
      where: { id: String(req.params.id) },
      include: {
        coverages: true,
        exclusions: true,
        ratingRules: true,
        eligibilityRules: true,
      },
    });
    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Insurance product not found');
    }
    res.json({ success: true, data: product });
  } catch (err) {
    next(err);
  }
});

const createProductSchema = z.object({
  code: z.string().min(3).max(30),
  name: z.string().min(3).max(120),
  type: z.enum(['HEALTH', 'VEHICLE', 'HOME', 'LIFE', 'TRAVEL']),
  description: z.string().min(10).max(500),
  baseRateMinor: z.number().int().positive(),
  minCoverageMinor: z.number().int().positive(),
  maxCoverageMinor: z.number().int().positive(),
});

router.post('/', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const data = createProductSchema.parse(req.body);
    const product = await prisma.insuranceProduct.create({ data });
    await recordAuditLog({
      actorId: req.user!.id,
      action: 'PRODUCT_CREATED',
      entityType: 'InsuranceProduct',
      entityId: product.id,
      afterJson: product,
      requestId: req.requestId,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: product });
  } catch (err) {
    next(err);
  }
});

export default router;
