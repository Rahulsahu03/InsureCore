import { Router } from 'express';
import { z } from 'zod';
import { recordAuditLog } from '../lib/audit';
import { identityVerificationMock } from '../lib/integrations';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);

router.get('/', requireRole('AGENT', 'UNDERWRITER', 'ADMIN', 'CLAIMS_OFFICER'), async (req, res, next) => {
  try {
    const where =
      req.user!.role === 'AGENT' ? { assignedAgentId: req.user!.id } : {};

    const customers = await prisma.customer.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { policies: true, quotes: true, claims: true } },
      },
    });
    res.json({ success: true, data: customers });
  } catch (err) {
    next(err);
  }
});

const createCustomerSchema = z.object({
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  email: z.string().email(),
  phone: z.string().min(7).max(20).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  riskProfile: z.enum(['LOW', 'STANDARD', 'HIGH']).default('STANDARD'),
});

router.post('/', requireRole('AGENT', 'ADMIN'), async (req, res, next) => {
  try {
    const data = createCustomerSchema.parse(req.body);
    const kyc = await identityVerificationMock.verifyApplicant({
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
    });

    const customer = await prisma.customer.create({
      data: {
        ...data,
        assignedAgentId: req.user!.role === 'AGENT' ? req.user!.id : undefined,
        kycStatus: kyc.verified ? 'VERIFIED_SANDBOX' : 'PENDING',
      },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      action: 'CUSTOMER_CREATED',
      entityType: 'Customer',
      entityId: customer.id,
      afterJson: { email: customer.email, kycStatus: customer.kycStatus },
      requestId: req.requestId,
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: customer });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireRole('AGENT', 'UNDERWRITER', 'ADMIN', 'POLICYHOLDER'), async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { id: String(req.params.id) },
      include: { policies: true, quotes: true },
    });
    if (!customer) {
      throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found');
    }
    if (req.user!.role === 'AGENT' && customer.assignedAgentId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only access assigned customers');
    }
    if (req.user!.role === 'POLICYHOLDER' && customer.userId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only access your own customer profile');
    }
    res.json({ success: true, data: customer });
  } catch (err) {
    next(err);
  }
});

export default router;
