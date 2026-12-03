import { Request, Response, NextFunction } from 'express';
import { prisma } from '@enterprise-hms/database';
import { AppError } from './errors';

export function getPlatformTenantCode(): string {
  return (process.env.PLATFORM_TENANT_CODE || 'ATRIOWINGS-PLATFORM').trim();
}

export const PLATFORM_TENANT_CODE = getPlatformTenantCode();

const platformTenantCache = new Map<string, { code: string; value: boolean }>();

export function isPlatformTenantCode(code?: string | null): boolean {
  const expected = getPlatformTenantCode();
  return Boolean(code && expected && code === expected);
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
          'This action is available only to the software provider (platform owner).',
          'PLATFORM_ONLY'
        )
      );
    }
    const allowed = await isPlatformTenant(tenantId);
    if (!allowed) {
      return next(
        AppError.forbidden(
          'This action is available only to the software provider (platform owner).',
          'PLATFORM_ONLY'
        )
      );
    }
    next();
  } catch (err) {
    next(err);
  }
}
