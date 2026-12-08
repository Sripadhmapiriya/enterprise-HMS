import { Request, Response, NextFunction } from 'express';
import { prisma } from '@enterprise-hms/database';
import { AppError } from './errors';

export const PLATFORM_TENANT_CODE = process.env.PLATFORM_TENANT_CODE || 'ATRIOWINGS-PLATFORM';

export const PLATFORM_ADMIN_ROLES = [
  'Platform Super Admin',
  'System Administrator',
  'Super Admin',
] as const;

const platformTenantCache = new Map<string, boolean>();

export function isPlatformTenantCode(code?: string | null): boolean {
  return Boolean(code && code === PLATFORM_TENANT_CODE);
}

export function isPlatformAdminRole(roles?: string[] | null): boolean {
  if (!Array.isArray(roles)) return false;
  return roles.some((r) => (PLATFORM_ADMIN_ROLES as readonly string[]).includes(r));
}

export function clearPlatformTenantCache(tenantId?: string) {
  if (tenantId) {
    platformTenantCache.delete(tenantId);
  } else {
    platformTenantCache.clear();
  }
}

export async function isPlatformTenant(tenantId: string): Promise<boolean> {
  if (!tenantId) return false;
  const cached = platformTenantCache.get(tenantId);
  if (cached !== undefined) return cached;

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { code: true },
  });
  const result = isPlatformTenantCode(tenant?.code);
  platformTenantCache.set(tenantId, result);
  return result;
}

export async function requirePlatformTenant(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      return next(
        AppError.forbidden(
          'This action is available only to the Atriowings Platform Super Admin.',
          'PLATFORM_ONLY'
        )
      );
    }
    const allowedTenant = await isPlatformTenant(tenantId);
    const allowedRole = isPlatformAdminRole(req.user?.roles);
    if (!allowedTenant || !allowedRole) {
      return next(
        AppError.forbidden(
          'This action is available only to the Atriowings Platform Super Admin.',
          'PLATFORM_ONLY'
        )
      );
    }
    next();
  } catch (err) {
    next(err);
  }
}
