import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/appError';
import { UserRole } from '../types/roles';

export interface AuthPayload {
  userId: string;
  role: UserRole;
  branchId?: string;
  email: string;
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthPayload;
    req.user = decoded;
    next();
  } catch {
    next(new AppError('Invalid or expired access token', 401, 'UNAUTHORIZED'));
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    try {
      req.user = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthPayload;
    } catch {
      // Ignore invalid optional token
    }
  }
  next();
}

export function authorizeRoles(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!roles.includes(req.user.role)) {
      return next(
        new AppError('You do not have permission to perform this action', 403, 'FORBIDDEN')
      );
    }
    next();
  };
}

/**
 * Enforces branch-level isolation:
 * - super_admin can access any branch
 * - branch_admin / kitchen_staff / delivery_partner / waiter / cashier can only access their assigned branch
 */
export function resolveBranchScope(req: Request, requestedBranchId?: string): string | undefined {
  if (!req.user) return requestedBranchId;
  if (req.user.role === 'super_admin' || req.user.role === 'customer') {
    return requestedBranchId;
  }
  if (!req.user.branchId) {
    throw new AppError('User is not assigned to any restaurant branch', 403, 'BRANCH_REQUIRED');
  }
  if (requestedBranchId && requestedBranchId !== req.user.branchId) {
    throw new AppError('Cross-branch access is not permitted', 403, 'FORBIDDEN_BRANCH');
  }
  return req.user.branchId;
}
