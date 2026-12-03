import { Request, Response, NextFunction } from 'express';
import { prisma, createTenantClient } from '@enterprise-hms/database';
import { AuthTokenPayload } from '@enterprise-hms/types';
import { authService } from '../services/authService';
import { entitlementService } from '../services/entitlementService';
import { AppError } from '../utils/errors';

declare global {
  namespace Express {
    interface Request {
      user?: AuthTokenPayload;
      tenantId?: string;
      hospitalId?: string;
      branchId?: string;
      prismaTenant?: any;
    }
  }
}

export async function authenticateToken(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers['authorization'];
  let token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  // Also support ?token=... query parameter for direct browser anchor/downloads
  if (!token && typeof req.query?.token === 'string') {
    token = req.query.token;
  }

  if (!token) {
    return next(AppError.unauthorized('Authentication token missing.'));
  }

  try {
    const payload = authService.verifyAccessToken(token);
    req.user = payload;
    req.tenantId = payload.tenantId;
    req.hospitalId = payload.hospitalId;
    req.branchId = payload.branchId;

    // Attach tenant-scoped Prisma client
    req.prismaTenant = createTenantClient(payload.tenantId, prisma);

    // Support dynamic branch switcher via x-branch-id or x-hospital-id header
    const requestedBranchId = (req.headers['x-branch-id'] as string)?.trim();
    if (requestedBranchId) {
      // Security check: Validate that the requested branch belongs to the user's tenant
      // And verify user is allowed to act on this branch
      const branch = await req.prismaTenant.branch.findFirst({
        where: { id: requestedBranchId, isActive: true },
        include: { hospital: true },
      });

      if (!branch) {
        return next(AppError.forbidden(`Invalid branch ID or branch is inactive: "${requestedBranchId}"`));
      }

      // Tenant isolation: a branch switch may never cross into another tenant,
      // not even for Hospital Admins (each hospital's admin holds that role).
      if (branch.hospital.tenantId !== payload.tenantId) {
        return next(
          AppError.forbidden('Unauthorized branch access. Branch belongs to another organization.')
        );
      }

      // Check if user has staff assignment or admin privileges
      const isSystemAdmin =
        payload.roles.includes('System Administrator') ||
        payload.roles.includes('Super Admin') ||
        payload.roles.includes('Hospital Admin') ||
        payload.permissions.includes('*');

      if (!isSystemAdmin) {
        // Normal users must be assigned to this branch
        const staff = await req.prismaTenant.staff.findFirst({
          where: { userId: payload.userId, branchId: requestedBranchId, isActive: true },
        });
        const doctor = await req.prismaTenant.doctor.findFirst({
          where: { userId: payload.userId, branchId: requestedBranchId, isActive: true },
        });

        if (!staff && !doctor) {
          return next(
            AppError.forbidden(`Unauthorized branch access. You are not assigned to branch "${branch.name}".`)
          );
        }
      }

      req.branchId = branch.id;
      req.hospitalId = branch.hospitalId;
    }

    next();
  } catch (err) {
    next(err);
  }
}

export function requirePermission(permissionCode: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }

    const permissions = req.user.permissions || [];
    const roles = req.user.roles || [];
    const hasPermission =
      roles.includes('System Administrator') ||
      roles.includes('Super Admin') ||
      permissions.includes('*') ||
      permissions.includes('superadmin') ||
      permissions.includes(permissionCode) ||
      permissions.some((p) => {
        if (p.endsWith('.*')) {
          const prefix = p.slice(0, -2);
          return permissionCode.startsWith(prefix + '.');
        }
        return false;
      });

    if (!hasPermission) {
      return next(
        AppError.forbidden(`Missing required permission: "${permissionCode}"`)
      );
    }

    next();
  };
}

export function requireAnyPermission(permissionCodes: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }

    const permissions = req.user.permissions || [];
    const roles = req.user.roles || [];
    const isAdmin =
      roles.includes('System Administrator') ||
      roles.includes('Super Admin') ||
      permissions.includes('*') ||
      permissions.includes('superadmin');

    if (isAdmin) {
      return next();
    }

    const hasAny = permissionCodes.some((code) =>
      permissions.includes(code) ||
      permissions.some((p) => p.endsWith('.*') && code.startsWith(p.slice(0, -1)))
    );

    if (!hasAny) {
      return next(
        AppError.forbidden(`Missing required permission: one of "${permissionCodes.join(', ')}"`)
      );
    }

    next();
  };
}

export function requireRole(roleName: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }

    const roles = req.user.roles || [];
    const hasRole = roles.includes('SuperAdmin') || roles.includes(roleName);

    if (!hasRole) {
      return next(AppError.forbidden(`Missing required role: "${roleName}"`));
    }

    next();
  };
}

export function requireModule(moduleId: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const tenantId = req.tenantId || (req.headers['x-tenant-id'] as string);

    if (!tenantId) {
      // If tenantId is not yet resolved, require auth
      return next(AppError.unauthorized('Tenant context required to evaluate module access'));
    }

    try {
      const isEnabled = await entitlementService.isModuleEnabled(tenantId, moduleId);
      if (!isEnabled) {
        // Return 404 MODULE_NOT_ENABLED so module existence is not leaked
        return next(AppError.moduleNotEnabled(moduleId));
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function clearEntitlementsCache(tenantId?: string) {
  entitlementService.invalidateCache(tenantId);
}
