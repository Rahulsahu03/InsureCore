import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { loginSchema, registerSchema } from '@insurecore/shared';
import { env } from '../config/env';
import { recordAuditLog } from '../lib/audit';
import { identityVerificationMock, messagingSandbox } from '../lib/integrations';
import { prisma } from '../lib/prisma';
import { authenticate, signAccessToken, signRefreshToken } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function setAuthCookies(res: any, accessToken: string, refreshToken: string) {
  res.cookie('insurecore_access', accessToken, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    maxAge: 15 * 60 * 1000,
    path: '/',
  });
  res.cookie('insurecore_refresh', refreshToken, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/v1/auth',
  });
}

router.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { email: data.email.toLowerCase() } });
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const policyholderRole = await prisma.role.findUnique({
      where: { name: 'POLICYHOLDER' },
    });
    if (!policyholderRole) {
      throw new AppError(500, 'ROLE_MISSING', 'Default policyholder role is not seeded');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const kyc = await identityVerificationMock.verifyApplicant({
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email.toLowerCase(),
    });

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: data.email.toLowerCase(),
          passwordHash,
          firstName: data.firstName,
          lastName: data.lastName,
          phone: data.phone,
          roleId: policyholderRole.id,
        },
        include: { role: true },
      });

      await tx.customer.create({
        data: {
          userId: created.id,
          firstName: created.firstName,
          lastName: created.lastName,
          email: created.email,
          phone: created.phone,
          kycStatus: kyc.verified ? 'VERIFIED_SANDBOX' : 'PENDING',
        },
      });

      await recordAuditLog(
        {
          actorId: created.id,
          action: 'USER_REGISTERED',
          entityType: 'User',
          entityId: created.id,
          afterJson: { email: created.email, role: 'POLICYHOLDER' },
          requestId: req.requestId,
          ipAddress: req.ip,
        },
        tx,
      );

      return created;
    });

    await messagingSandbox.sendEmail(
      user.email,
      'Welcome to InsureCore',
      `Hello ${user.firstName}, your InsureCore sandbox account is active.`,
    );

    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role.name,
    });
    const jti = crypto.randomUUID();
    const refreshToken = signRefreshToken({ sub: user.id, jti });

    await prisma.refreshToken.create({
      data: {
        tokenHash: hashToken(refreshToken),
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        userAgent: req.header('user-agent'),
        ipAddress: req.ip,
      },
    });

    setAuthCookies(res, accessToken, refreshToken);

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role.name,
        },
        accessToken,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: data.email.toLowerCase() },
      include: {
        role: {
          include: { permissions: { include: { permission: true } } },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role.name,
    });
    const jti = crypto.randomUUID();
    const refreshToken = signRefreshToken({ sub: user.id, jti });

    await prisma.refreshToken.create({
      data: {
        tokenHash: hashToken(refreshToken),
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        userAgent: req.header('user-agent'),
        ipAddress: req.ip,
      },
    });

    await recordAuditLog({
      actorId: user.id,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user.id,
      requestId: req.requestId,
      ipAddress: req.ip,
    });

    setAuthCookies(res, accessToken, refreshToken);

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role.name,
          permissions: user.role.permissions.map((p) => p.permission.code),
        },
        accessToken,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const rawRefresh =
      (req.cookies?.insurecore_refresh as string | undefined) ||
      z.object({ refreshToken: z.string().optional() }).parse(req.body ?? {}).refreshToken;

    if (!rawRefresh) {
      throw new AppError(401, 'REFRESH_REQUIRED', 'Refresh token missing');
    }

    const decoded = jwt.verify(rawRefresh, env.jwtRefreshSecret) as { sub: string; jti: string };
    const tokenHash = hashToken(rawRefresh);
    const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new AppError(401, 'REFRESH_REVOKED', 'Refresh token is invalid or revoked');
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: { role: true },
    });
    if (!user || !user.isActive) {
      throw new AppError(401, 'UNAUTHORIZED', 'User not active');
    }

    const newAccessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role.name,
    });
    const newRefreshToken = signRefreshToken({ sub: user.id, jti: crypto.randomUUID() });
    const newHash = hashToken(newRefreshToken);

    await prisma.$transaction([
      prisma.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date(), replacedBy: newHash },
      }),
      prisma.refreshToken.create({
        data: {
          tokenHash: newHash,
          userId: user.id,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          userAgent: req.header('user-agent'),
          ipAddress: req.ip,
        },
      }),
    ]);

    setAuthCookies(res, newAccessToken, newRefreshToken);

    res.json({
      success: true,
      data: { accessToken: newAccessToken },
    });
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError(401, 'INVALID_REFRESH', 'Invalid refresh token'));
  }
});

router.post('/logout', authenticate, async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.insurecore_refresh as string | undefined;
    if (rawRefresh) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(rawRefresh), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await recordAuditLog({
      actorId: req.user?.id,
      action: 'USER_LOGOUT',
      entityType: 'User',
      entityId: req.user?.id || 'unknown',
      requestId: req.requestId,
      ipAddress: req.ip,
    });

    res.clearCookie('insurecore_access', { path: '/' });
    res.clearCookie('insurecore_refresh', { path: '/api/v1/auth' });
    res.json({ success: true, data: { loggedOut: true } });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        isActive: true,
        createdAt: true,
        role: { select: { name: true, description: true } },
        customerProfile: true,
      },
    });
    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
});

export default router;
