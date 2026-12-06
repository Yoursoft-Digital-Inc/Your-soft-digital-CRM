import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, DecodedToken } from '../utils/jwt';
import { ServiceUnavailableError, UnauthorizedError } from '../errors/HttpErrors';
import { ErrorCodes } from '../errors/errorCodes';
import { prisma } from '../../config/database';
import { logger } from '../utils/logger';
import { authManager } from '../../modules/auth/auth.manager';
import { getRequestSecurityPolicy, hasMfaProof, sessionDeadline } from '../../modules/settings/security-policy';

/**
 * Authentication middleware
 * Verifies JWT access token and attaches user info to request
 */
export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // Get token from header
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      throw new UnauthorizedError(
        'No authorization header provided',
        ErrorCodes.AUTH_TOKEN_INVALID
      );
    }

    // Check Bearer format
    const parts = authHeader.split(' ');

    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      throw new UnauthorizedError(
        'Invalid authorization header format. Use: Bearer <token>',
        ErrorCodes.AUTH_TOKEN_INVALID
      );
    }

    const token = parts[1];

    // Verify token
    let decoded: DecodedToken;

    try {
      decoded = verifyAccessToken(token);
    } catch (error: any) {
      if (error.name === 'TokenExpiredError') {
        throw new UnauthorizedError(
          'Access token has expired',
          ErrorCodes.AUTH_TOKEN_EXPIRED
        );
      }

      throw new UnauthorizedError(
        'Invalid access token',
        ErrorCodes.AUTH_TOKEN_INVALID
      );
    }

    // Verify token type
    if (decoded.type !== 'access') {
      throw new UnauthorizedError(
        'Invalid token type',
        ErrorCodes.AUTH_TOKEN_INVALID
      );
    }

    const policy = decoded.tenantId ? await getRequestSecurityPolicy(decoded.tenantId) : null;
    if (policy && !hasMfaProof(policy, decoded)) {
      throw new UnauthorizedError('Two-step verification is required. Please sign in again.', 'TWO_STEP_REQUIRED');
    }
    res.locals.securityProof = {
      userId: decoded.userId, mfaVersion: decoded.mfaVersion,
      twoStepVerifiedAt: decoded.twoStepVerifiedAt, mfaActivationProof: decoded.mfaActivationProof,
    };
    if (decoded.tenantId && !decoded.sessionId) {
      throw new UnauthorizedError('Please sign in again to start a secure session.');
    }

    if (decoded.sessionId) {
      let validated = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        const session = await authManager.getSessionById(decoded.sessionId);

        if (!session || session.userId !== decoded.userId) {
          throw new UnauthorizedError('Session not found. Please log in again.', ErrorCodes.AUTH_TOKEN_INVALID);
        }
        if (session.revokedAt) {
          throw new UnauthorizedError('Your session has been revoked. Please log in again.', ErrorCodes.AUTH_TOKEN_INVALID);
        }

        const deadline = policy ? sessionDeadline(session, policy.sessionTimeoutMinutes) : session.expiresAt;
        const timedOut = deadline <= new Date();
        const replaced = session.forceLogoutAt && session.forceLogoutAt <= new Date();
        if (timedOut || replaced) {
          // A concurrent activity update may have made this snapshot obsolete.
          const revoked = await prisma.refreshToken.updateMany({
            where: {
              id: session.id, userId: decoded.userId, revokedAt: null,
              lastSeenAt: session.lastSeenAt, expiresAt: session.expiresAt, forceLogoutAt: session.forceLogoutAt,
            },
            data: { revokedAt: new Date(), revokedReason: timedOut ? 'SESSION_TIMEOUT' : session.revokedReason || 'REPLACED_BY_NEW_LOGIN' },
          });
          if (revoked.count === 0) continue;
          throw new UnauthorizedError(timedOut
            ? 'Your session has expired. Please log in again.'
            : 'This device was signed out because your account was used on another device.',
          timedOut ? ErrorCodes.AUTH_TOKEN_EXPIRED : ErrorCodes.AUTH_TOKEN_INVALID);
        }

        // Polling and ordinary API reads must never renew an idle browser session.
        res.locals.sessionExpiresAt = deadline;
        validated = true;
        break;
      }
      if (!validated) throw new ServiceUnavailableError('Session changed while being checked. Please retry.');
    }

    // Attach user context to request
    req.user = {
      userId: decoded.userId,
      email: decoded.email,
      tenantId: decoded.tenantId ?? '',
      employeeId: decoded.employeeId,
      sessionId: decoded.sessionId,
      role: decoded.role,
      requestId: req.requestId || '',
    };

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Optional authentication middleware
 * Does not fail if no token provided, but validates if present
 */
export async function optionalAuthenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return next();
    }

    await authenticate(req, res, (error) => {
      if (error) {
        delete req.user;
        logger.debug('Optional authentication rejected', { error });
      }
      next();
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Load full employee data with permissions
 * Must be used after authenticate middleware
 */
export async function loadEmployee(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user?.employeeId || !req.user?.tenantId) {
      throw new UnauthorizedError(
        'Employee context not found',
        ErrorCodes.EMPLOYEE_NOT_FOUND
      );
    }

    const employee = await prisma.employee.findUnique({
      where: { id: req.user.employeeId },
      include: {
        role: {
          include: {
            permissions: {
              include: {
                permission: true,
              },
            },
          },
        },
        tenant: true,
        user: true,
      },
    });

    if (!employee) {
      throw new UnauthorizedError(
        'Employee not found',
        ErrorCodes.EMPLOYEE_NOT_FOUND
      );
    }

    if (!employee.isActive) {
      throw new UnauthorizedError(
        'Employee account is inactive',
        ErrorCodes.AUTH_USER_INACTIVE
      );
    }

    // Attach employee and permissions to request
    req.employee = employee as any;
    req.tenant = employee.tenant;
    req.permissions = employee.role.permissions.map((rp) => rp.permission.code);

    // Enrich user context with role name + requestId
    if (req.user) {
      req.user.role = employee.role.name;
      if (!req.user.requestId && req.requestId) {
        req.user.requestId = req.requestId;
      }
    }

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Combined middleware: authenticate + loadEmployee
 */
export async function authenticateWithEmployee(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  await authenticate(req, res, async (err) => {
    if (err) return next(err);
    await loadEmployee(req, res, next);
  });
}
