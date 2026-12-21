import crypto from 'crypto';
import { Router } from 'express';
import multer from 'multer';
import { recordAuditLog } from '../lib/audit';
import { storageProvider } from '../lib/integrations';
import { prisma } from '../lib/prisma';
import { enqueueDocumentScan } from '../lib/redis';
import { authenticate } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only PDF, PNG, and JPG files are allowed'));
      return;
    }
    cb(null, true);
  },
});

router.use(authenticate);

// List documents accessible to user
router.get('/', async (req, res, next) => {
  try {
    let where: Record<string, unknown> = {};
    if (req.user!.role === 'POLICYHOLDER') {
      where = { uploadedById: req.user!.id };
    }
    const docs = await prisma.document.findMany({
      where,
      select: {
        id: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        status: true,
        policyId: true,
        claimId: true,
        createdAt: true,
        uploadedBy: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: docs });
  } catch (err) {
    next(err);
  }
});

// Upload document securely to private storage
router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError(400, 'FILE_REQUIRED', 'Please attach a PDF, PNG, or JPG file');
    }

    const { policyId, claimId, evidenceType } = req.body as {
      policyId?: string;
      claimId?: string;
      evidenceType?: string;
    };

    if (claimId) {
      const claim = await prisma.claim.findUnique({
        where: { id: claimId },
        include: { customer: true },
      });
      if (!claim) throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found');
      if (req.user!.role === 'POLICYHOLDER' && claim.customer.userId !== req.user!.id) {
        throw new AppError(403, 'FORBIDDEN', 'Cannot upload evidence to another customer claim');
      }
    }

    const safeExt =
      req.file.mimetype === 'application/pdf'
        ? 'pdf'
        : req.file.mimetype === 'image/png'
          ? 'png'
          : 'jpg';
    const storageKey = `${new Date().getFullYear()}/${crypto.randomUUID()}.${safeExt}`;
    const { checksumSha256 } = await storageProvider.putObject(storageKey, req.file.buffer);

    const doc = await prisma.$transaction(async (tx) => {
      const created = await tx.document.create({
        data: {
          uploadedById: req.user!.id,
          policyId: policyId || null,
          claimId: claimId || null,
          fileName: req.file!.originalname,
          mimeType: req.file!.mimetype,
          sizeBytes: req.file!.size,
          storageKey,
          checksumSha256,
          status: 'PENDING_SCAN',
        },
      });

      if (claimId) {
        await tx.claimEvidence.create({
          data: {
            claimId,
            documentId: created.id,
            evidenceType: evidenceType || 'SUPPORTING_DOCUMENT',
          },
        });
      }

      await recordAuditLog(
        {
          actorId: req.user!.id,
          action: 'DOCUMENT_UPLOADED',
          entityType: 'Document',
          entityId: created.id,
          afterJson: { fileName: created.fileName, sizeBytes: created.sizeBytes, claimId },
          requestId: req.requestId,
          ipAddress: req.ip,
        },
        tx,
      );

      return created;
    });

    await enqueueDocumentScan(doc.id, storageKey);

    res.status(201).json({
      success: true,
      data: {
        id: doc.id,
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes,
        status: doc.status,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Authorized document download (never exposes public URLs)
router.get('/:id/download', async (req, res, next) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: String(req.params.id) },
      include: {
        claim: { include: { customer: true, assignments: { where: { isActive: true } } } },
        policy: { include: { customer: true } },
      },
    });
    if (!doc) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');

    const role = req.user!.role;
    let authorized = role === 'ADMIN' || role === 'UNDERWRITER' || role === 'FINANCE_OFFICER';

    if (role === 'POLICYHOLDER') {
      authorized =
        doc.uploadedById === req.user!.id ||
        doc.claim?.customer.userId === req.user!.id ||
        doc.policy?.customer.userId === req.user!.id;
    } else if (role === 'AGENT') {
      authorized =
        doc.uploadedById === req.user!.id ||
        doc.claim?.customer.assignedAgentId === req.user!.id ||
        doc.policy?.customer.assignedAgentId === req.user!.id;
    } else if (role === 'CLAIMS_OFFICER') {
      authorized =
        Boolean(doc.claim?.assignments.some((a) => a.officerId === req.user!.id)) ||
        doc.uploadedById === req.user!.id ||
        doc.claim?.status === 'SUBMITTED' ||
        doc.claim?.status === 'COMPLETENESS_CHECK';
    }

    if (!authorized) {
      await recordAuditLog({
        actorId: req.user!.id,
        action: 'UNAUTHORIZED_DOCUMENT_ACCESS_BLOCKED',
        entityType: 'Document',
        entityId: doc.id,
        requestId: req.requestId,
        ipAddress: req.ip,
      });
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to download this document');
    }

    const buffer = await storageProvider.getObject(doc.storageKey);
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${doc.fileName.replace(/"/g, '')}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

export default router;
