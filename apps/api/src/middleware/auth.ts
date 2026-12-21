import { UserRoleType } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { AppError } from './errorHandler';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRoleType;
  firstName: string;
  lastName: string;
  permissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signAccessToken(payload: { sub: string; email: string; role: UserRoleType }): string {
  return jwt.sign(payload, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function signRefreshToken(payload: { sub: string; jti: string }): string {
  return jwt.sign(payload, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const cookieToken = req.cookies?.insurecore_access as string | undefined;
    const authHeader = req.header('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const token = cookieToken || bearerToken;

    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    const decoded = jwt.verify(token, env.jwtAccessSecret) as {
      sub: string;
      email: string;
      role: UserRoleType;
    };

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new AppError(401, 'UNAUTHORIZED', 'User account is inactive or missing');
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role.name,
      firstName: user.firstName,
      lastName: user.lastName,
      permissions: user.role.permissions.map((rp) => rp.permission.code),
    };

    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError(401, 'INVALID_TOKEN', 'Invalid or expired access token'));
  }
}

export function requireRole(...roles: UserRoleType[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          `Role ${req.user.role} is not authorized to perform this action`,
        ),
      );
      return;
    }
    next();
  };
}

export function requirePermission(permissionCode: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (!req.user.permissions.includes(permissionCode) && req.user.role !== UserRoleType.ADMIN) {
      next(new AppError(403, 'FORBIDDEN', `Missing permission: ${permissionCode}`));
      return;
    }
    next();
  };
}

/**
 * CSRF protection for cookie-authenticated state-changing requests.
 */
export function csrfOriginCheck(req: Request, _res: Response, next: NextFunction): void {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  if (safeMethods.has(req.method)) {
    next();
    return;
  }
  if (req.path.startsWith('/api/v1/webhooks/')) {
    next();
    return;
  }
  const origin = req.header('origin');
  const host = req.header('host');
  const isSameHost = origin && host && (origin === `https://${host}` || origin === `http://${host}`);
  if (origin && !isSameHost && origin !== env.corsOrigin && env.nodeEnv === 'production') {
    next(new AppError(403, 'CSRF_ORIGIN_MISMATCH', 'Cross-origin request blocked'));
    return;
  }
  next();
}
