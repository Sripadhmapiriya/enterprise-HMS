import { Request, Response, NextFunction } from 'express';
import { prisma } from '@enterprise-hms/database';
import { AppError } from './errors';

export const PLATFORM_TENANT_CODE = process.env.PLATFORM_TENANT_CODE || 'DEMO-TENANT';

const platformTenantCache = new Map<string, boolean>();

export function isPlatformTenantCode(code?: string | null): boolean {
  return Boolean(code && code === PLATFORM_TENANT_CODE);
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
