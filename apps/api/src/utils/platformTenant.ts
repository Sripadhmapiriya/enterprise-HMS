import { Request, Response, NextFunction } from 'express';
import { prisma } from '@enterprise-hms/database';
import { AppError } from './errors';

export function getPlatformTenantCode(): string {
  return (process.env.PLATFORM_TENANT_CODE || 'ATRIOWINGS-PLATFORM').trim();
}

export const PLATFORM_ADMIN_ROLES = [
  'Platform Super Admin',
  'System Administrator',
  'Super Admin',
] as const;

export const PLATFORM_TENANT_CODE = getPlatformTenantCode();

const platformTenantCache = new Map<string, { code: string; value: boolean }>();

export function isPlatformTenantCode(code?: string | null): boolean {
  const expected = getPlatformTenantCode();
  return Boolean(code && expected && code === expected);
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
  const expected = getPlatformTenantCode();
  const cached = platformTenantCache.get(tenantId);
  if (cached && cached.code === expected) return cached.value;

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { code: true },
  });
  const result = isPlatformTenantCode(tenant?.code);
  platformTenantCache.set(tenantId, { code: expected, value: result });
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
