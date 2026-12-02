import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { authenticateToken, requirePermission } from '../middleware/auth';
import { clearEntitlementsCache } from '../middleware/auth';
import { requirePlatformTenant } from '../utils/platformTenant';
import { authService } from '../services/authService';
import { AppError } from '../utils/errors';
import { prisma } from '@enterprise-hms/database';
import {
  ModuleResolver,
  MODULE_CATALOG,
  EDITION_PRESETS,
} from '@enterprise-hms/modules';

const router = Router();
const resolver = new ModuleResolver();

const ToggleModuleSchema = z.object({
  enabled: z.boolean(),
  autoEnableDependencies: z.boolean().default(true),
});

const ApplyPresetSchema = z.object({
  presetId: z.string().min(1),
});

// All routes require authentication
router.use(authenticateToken);

// GET /api/v1/enterprise/modules (List all modules & tenant entitlement status)
router.get('/modules', requirePermission('enterprise.modules.read'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;

    // Fetch tenant entitlements from database
    const entitlements = await req.prismaTenant.tenantEntitlement.findMany({
      where: { tenantId },
    });

    const entitlementMap = new Map(entitlements.map((e: any) => [e.moduleId, e.enabled]));

    const allModules = resolver.getAllModules().map((mod) => {
      // Foundation is always enabled
      const isEnabled = mod.id === 'foundation' ? true : (entitlementMap.get(mod.id) ?? false);

      return {
        id: mod.id,
        name: mod.name,
        description: mod.description,
        kind: mod.kind,
        requires: mod.requires,
        integratesWith: mod.integratesWith,
        enabled: isEnabled,
        limits: mod.limits || null,
        routes: mod.web.routes,
      };
    });

    res.json({
      success: true,
      data: {
        modules: allModules,
        presets: Object.values(EDITION_PRESETS).map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
          modules: p.modules,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/v1/enterprise/modules/:id (Toggle module entitlement with dependency checks)
router.put('/modules/:id', requirePlatformTenant, requirePermission('enterprise.modules.manage'), async (req, res, next) => {
  try {
    const moduleId = req.params.id;
    const { enabled, autoEnableDependencies } = ToggleModuleSchema.parse(req.body);
    const tenantId = req.tenantId!;

    if (moduleId === 'foundation' && !enabled) {
      throw AppError.badRequest('The Foundation platform module cannot be disabled');
    }

    const targetManifest = resolver.getModule(moduleId);
    if (!targetManifest) {
      throw AppError.notFound(`Module "${moduleId}" not found in catalog`);
    }

    // Fetch all currently enabled modules for tenant
    const currentEntitlements = await req.prismaTenant.tenantEntitlement.findMany({
      where: { tenantId, enabled: true },
    });
    const currentlyEnabled = currentEntitlements.map((e: any) => e.moduleId);
    if (!currentlyEnabled.includes('foundation')) currentlyEnabled.push('foundation');

    const affectedModules: string[] = [];

    if (!enabled) {
      // Check if disabling violates dependency chain of other active modules
      const { canDisable, requiredBy } = resolver.canDisable(moduleId, currentlyEnabled);
      if (!canDisable) {
        throw AppError.badRequest(
          `Cannot disable "${targetManifest.name}" (${moduleId}) because it is required by active modules: ${requiredBy.join(', ')}`,
          'MODULE_DEPENDENCY_ERROR'
        );
      }

      await req.prismaTenant.tenantEntitlement.upsert({
        where: { tenantId_moduleId: { tenantId, moduleId } },
        update: { enabled: false },
        create: { tenantId, moduleId, enabled: false },
      });
      affectedModules.push(moduleId);
    } else {
      // Enabling: check dependencies
      if (autoEnableDependencies) {
        const { autoEnabled } = resolver.resolveDependencies([...currentlyEnabled, moduleId]);
        const modulesToEnable = [moduleId, ...autoEnabled];

        for (const modToEnable of modulesToEnable) {
          await req.prismaTenant.tenantEntitlement.upsert({
            where: { tenantId_moduleId: { tenantId, moduleId: modToEnable } },
            update: { enabled: true },
            create: { tenantId, moduleId: modToEnable, enabled: true },
          });
          affectedModules.push(modToEnable);
        }
      } else {
        await req.prismaTenant.tenantEntitlement.upsert({
          where: { tenantId_moduleId: { tenantId, moduleId } },
          update: { enabled: true },
          create: { tenantId, moduleId, enabled: true },
        });
        affectedModules.push(moduleId);
      }
    }

    // Explicit cache invalidation
    clearEntitlementsCache(tenantId);

    // Audit Log
    try {
      await req.prismaTenant.auditLog.create({
        data: {
          userId: req.user!.userId,
          action: enabled ? 'MODULE_ENABLED' : 'MODULE_DISABLED',
          entity: 'TenantEntitlement',
          entityId: moduleId,
          after: {
            moduleId,
            enabled,
            affectedModules,
          },
        },
      });
    } catch {
      // Non-blocking audit log
    }

    res.json({
      success: true,
      message: `Module "${targetManifest.name}" \${enabled ? 'enabled' : 'disabled'} successfully`,
      data: {
        moduleId,
        enabled,
        affectedModules,
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/enterprise/modules/apply-preset
router.post('/modules/apply-preset', requirePlatformTenant, requirePermission('enterprise.modules.manage'), async (req, res, next) => {
  try {
    const { presetId } = ApplyPresetSchema.parse(req.body);
    const tenantId = req.tenantId!;

    const preset = EDITION_PRESETS[presetId];
    if (!preset) {
      throw AppError.badRequest(`Unknown preset "${presetId}". Valid presets: ${Object.keys(EDITION_PRESETS).join(', ')}`);
    }

    const { enabled: resolvedModules } = resolver.resolveDependencies(preset.modules);
    const resolvedSet = new Set(resolvedModules);

    const allCatalogModules = resolver.getAllModules();

    await Promise.all(
      allCatalogModules.map((mod) => {
        const isEnabled = resolvedSet.has(mod.id);
        return req.prismaTenant.tenantEntitlement.upsert({
          where: { tenantId_moduleId: { tenantId, moduleId: mod.id } },
          update: { enabled: isEnabled },
          create: { tenantId, moduleId: mod.id, enabled: isEnabled },
        });
      })
    );

    clearEntitlementsCache(tenantId);

    // Audit
    try {
      await req.prismaTenant.auditLog.create({
        data: {
          userId: req.user!.userId,
          action: 'PRESET_APPLIED',
          entity: 'Tenant',
          entityId: tenantId,
          after: {
            presetId,
            enabledModules: resolvedModules,
          },
        },
      });
    } catch {
      // Non-blocking audit log
    }

    res.json({
      success: true,
      message: `Preset "${preset.name}" applied successfully`,
      data: {
        presetId,
        enabledModules: resolvedModules,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// MULTI-HOSPITAL GROUP & CROSS-SITE REPORTING
// ==========================================

// GET /api/v1/enterprise/hospitals (List all hospitals in network)
router.get('/hospitals', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const hospitals = await req.prismaTenant.hospital.findMany({
      where: { tenantId },
      include: {
        branches: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const enriched = await Promise.all(
      hospitals.map(async (h: any) => {
        const bedCount = await prisma.bed.count();
        const userCount = await req.prismaTenant.user.count({ where: { tenantId } });
        return {
          id: h.id,
          name: h.name,
          legalName: h.legalName,
          city: h.city,
          state: h.state,
          country: h.country,
          timezone: h.timezone,
          currency: h.currency,
          isActive: h.isActive,
          branchesCount: h.branches.length,
          totalBeds: bedCount,
          activeUsers: userCount,
        };
      })
    );

    res.json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
});

const RegisterHospitalSchema = z.object({
  name: z.string().min(2),
  legalName: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional().default('India'),
  timezone: z.string().optional().default('Asia/Kolkata'),
  currency: z.string().optional().default('INR'),
});

// POST /api/v1/enterprise/hospitals (Register hospital into network)
router.post('/hospitals', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const input = RegisterHospitalSchema.parse(req.body);

    const hospital = await req.prismaTenant.hospital.create({
      data: {
        tenantId,
        name: input.name,
        legalName: input.legalName,
        city: input.city,
        state: input.state,
        country: input.country,
        timezone: input.timezone,
        currency: input.currency,
        isActive: true,
      },
    });

    // Create default main branch for this hospital
    const branch = await req.prismaTenant.branch.create({
      data: {
        hospitalId: hospital.id,
        name: `${input.name} - Main Campus`,
        code: `${input.name.substring(0, 3).toUpperCase()}-MAIN`,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Hospital enrolled into enterprise network',
      data: { ...hospital, mainBranchId: branch.id },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/enterprise/cross-site-metrics (Cross-hospital aggregated group metrics)
router.get('/cross-site-metrics', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;

    const hospitalCount = await req.prismaTenant.hospital.count({ where: { tenantId } });
    const branchCount = await prisma.branch.count({ where: { hospital: { tenantId } } });
    const bedCount = await prisma.bed.count();
    const activeCensus = await req.prismaTenant.admission.count({ where: { status: 'ADMITTED' } });
    const totalPatients = await req.prismaTenant.patient.count({ where: { tenantId } });

    const billAggregate = await req.prismaTenant.bill.aggregate({
      _sum: { grossTotal: true, paidAmount: true },
    });

    res.json({
      success: true,
      data: {
        networkOverview: {
          totalHospitals: hospitalCount,
          totalBranches: branchCount,
          totalLicensedBeds: bedCount,
          activeNetworkCensus: activeCensus,
          networkOccupancyRate: bedCount > 0 ? Number(((activeCensus / bedCount) * 100).toFixed(1)) : 0,
          totalRegisteredPatients: totalPatients,
        },
        financialConsolidation: {
          grossGroupRevenue: Number(billAggregate._sum.grossTotal || 0),
          netGroupCollections: Number(billAggregate._sum.paidAmount || 0),
          currency: 'INR',
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/enterprise/subscriptions (Enterprise subscription & limits)
router.get('/subscriptions', async (req, res, next) => {
  try {
    res.json({
      success: true,
      data: {
        enterprisePlan: 'Global Healthcare Enterprise Suite',
        status: 'ACTIVE',
        tier: 'UNLIMITED_ENTERPRISE',
        limits: {
          maxHospitals: 25,
          maxBranches: 100,
          maxBeds: 5000,
          maxConcurrentUsers: 10000,
        },
        complianceLevel: 'HIPAA_ABDM_NABH_COMPLIANT',
      },
    });
  } catch (err) {
    next(err);
  }
});

const CreateClientHospitalSchema = z.object({
  hospitalName: z.string().trim().min(2),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  branchName: z.string().trim().optional(),
  adminFirstName: z.string().trim().min(1),
  adminLastName: z.string().trim().min(1),
  adminEmail: z.string().trim().email().transform((v) => v.toLowerCase()),
  adminPassword: z.string().min(6),
  presetId: z.string().trim().default('hospital-standard'),
});

// GET /api/v1/enterprise/client-hospitals (Vendor list of all client hospitals/tenants)
router.get('/client-hospitals', requirePlatformTenant, requirePermission('enterprise.modules.manage'), async (req, res, next) => {
  try {
    const [tenants, patientCounts] = await Promise.all([
      prisma.tenant.findMany({
        include: {
          hospitals: {
            include: {
              branches: { select: { id: true, name: true, code: true, isActive: true } },
            },
          },
          entitlements: { where: { enabled: true }, select: { moduleId: true } },
          roles: {
            where: { name: 'Hospital Admin' },
            include: {
              users: {
                include: { user: { select: { email: true, firstName: true, lastName: true } } },
              },
            },
          },
          _count: { select: { users: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.patient.groupBy({
        by: ['tenantId'],
        _count: { _all: true },
      }),
    ]);

    const patientCountMap = new Map(patientCounts.map((p) => [p.tenantId, p._count._all]));

    const data = tenants.map((t) => {
      const hospital = t.hospitals[0] || null;
      const adminUser = t.roles[0]?.users[0]?.user || null;
      return {
        tenantId: t.id,
        tenantCode: t.code,
        tenantName: t.name,
        isActive: t.isActive,
        createdAt: t.createdAt,
        hospitalId: hospital?.id || null,
        hospitalName: hospital?.name || t.name,
        city: hospital?.city || null,
        state: hospital?.state || null,
        branches: hospital?.branches || [],
        adminEmail: adminUser?.email || null,
        userCount: t._count.users,
        patientCount: patientCountMap.get(t.id) ?? 0,
        enabledModules: t.entitlements.map((e) => e.moduleId),
      };
    });

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/enterprise/client-hospitals (Provision a new isolated client hospital)
router.post('/client-hospitals', requirePlatformTenant, requirePermission('enterprise.modules.manage'), async (req, res, next) => {
  try {
    const input = CreateClientHospitalSchema.parse(req.body);
    const preset = (EDITION_PRESETS as Record<string, { id: string; name: string; modules: string[] }>)[input.presetId];
    if (!preset) {
      throw AppError.badRequest(`Unknown edition preset "${input.presetId}"`);
    }

    const existingUser = await prisma.user.findUnique({ where: { email: input.adminEmail } });
    if (existingUser) {
      throw AppError.badRequest(`A user with email "${input.adminEmail}" already exists`);
    }

    const callerTenantId = req.tenantId!;
    const callerRoles = await prisma.role.findMany({
      where: { tenantId: callerTenantId },
      include: { permissions: { select: { permissionId: true } } },
    });
    const callerRolePermMap = new Map<string, string[]>(
      callerRoles.map((r) => [r.name, r.permissions.map((p) => p.permissionId)])
    );

    const slug = input.hospitalName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'hospital';
    const tenantCode = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
    const resolvedBranchName = input.branchName || 'Main Branch';

    const resolvedDeps = resolver.resolveDependencies(preset.modules);
    const enabledSet = new Set<string>(['foundation', ...resolvedDeps.enabled]);
    const allModules = resolver.getAllModules();
    const passwordHash = await authService.hashPassword(input.adminPassword);

    const standardRoleNames = [
      'Hospital Admin',
      'Doctor',
      'Nurse',
      'Receptionist',
      'Pharmacist',
      'Billing Clerk',
    ];

    const created = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: `${input.hospitalName} Organization`,
          code: tenantCode,
        },
      });

      const hospital = await tx.hospital.create({
        data: {
          tenantId: tenant.id,
          name: input.hospitalName,
          city: input.city || null,
          state: input.state || null,
          country: 'India',
          timezone: 'Asia/Kolkata',
          currency: 'INR',
        },
      });

      const branch = await tx.branch.create({
        data: {
          hospitalId: hospital.id,
          name: resolvedBranchName,
          code: 'MAIN-01',
        },
      });

      const genDept = await tx.department.create({
        data: {
          branchId: branch.id,
          name: 'General Medicine',
          code: 'GEN',
        },
      });

      await tx.department.create({
        data: {
          branchId: branch.id,
          name: 'Emergency Department',
          code: 'ER',
          type: 'EMERGENCY',
        },
      });

      let hospitalAdminRoleId = '';
      for (const roleName of standardRoleNames) {
        const role = await tx.role.create({
          data: {
            tenantId: tenant.id,
            name: roleName,
            isSystem: roleName === 'Hospital Admin',
          },
        });
        if (roleName === 'Hospital Admin') {
          hospitalAdminRoleId = role.id;
        }
        const permIds = callerRolePermMap.get(roleName) || [];
        if (permIds.length > 0) {
          await tx.rolePermission.createMany({
            data: permIds.map((permissionId) => ({ roleId: role.id, permissionId })),
            skipDuplicates: true,
          });
        }
      }

      await tx.tenantEntitlement.createMany({
        data: allModules.map((m) => ({
          tenantId: tenant.id,
          moduleId: m.id,
          enabled: enabledSet.has(m.id),
        })),
      });

      const adminUser = await tx.user.create({
        data: {
          tenantId: tenant.id,
          email: input.adminEmail,
          passwordHash,
          firstName: input.adminFirstName,
          lastName: input.adminLastName,
        },
      });

      await tx.userRole.create({
        data: {
          userId: adminUser.id,
          roleId: hospitalAdminRoleId,
        },
      });

      await tx.staff.create({
        data: {
          userId: adminUser.id,
          branchId: branch.id,
          departmentId: genDept.id,
          designation: 'Hospital Admin',
        },
      });

      await tx.hospitalSetting.create({
        data: {
          hospitalId: hospital.id,
          key: 'hospital.displayName',
          value: input.hospitalName,
        },
      });

      return { tenant, hospital, branch };
    });

    // Best-effort non-blocking clone of lab catalog from caller tenant
    try {
      const [categories, services, parameters] = await Promise.all([
        prisma.diagnosticCategory.findMany({ where: { tenantId: callerTenantId } }),
        prisma.diagnosticService.findMany({
          where: { tenantId: callerTenantId },
          include: { panels: true },
        }),
        prisma.diagnosticParameter.findMany({
          where: { tenantId: callerTenantId },
          include: { ranges: true },
        }),
      ]);

      const categoryMap = new Map<string, string>();
      for (const cat of categories) {
        const newCat = await prisma.diagnosticCategory.create({
          data: {
            tenantId: created.tenant.id,
            name: cat.name,
            description: cat.description,
            type: cat.type,
            status: cat.status,
          },
        });
        categoryMap.set(cat.id, newCat.id);
      }

      const paramMap = new Map<string, string>();
      for (const param of parameters) {
        const newParam = await prisma.diagnosticParameter.create({
          data: {
            tenantId: created.tenant.id,
            name: param.name,
            code: param.code,
            unit: param.unit,
            resultType: param.resultType,
            status: param.status,
          },
        });
        paramMap.set(param.id, newParam.id);

        if (param.ranges.length > 0) {
          await prisma.diagnosticParameterRange.createMany({
            data: param.ranges.map((r) => ({
              parameterId: newParam.id,
              gender: r.gender,
              minAge: r.minAge,
              maxAge: r.maxAge,
              minRange: r.minRange,
              maxRange: r.maxRange,
              criticalLow: r.criticalLow,
              criticalHigh: r.criticalHigh,
              normalText: r.normalText,
            })),
          });
        }
      }

      for (const svc of services) {
        const mappedCatId = categoryMap.get(svc.categoryId);
        if (!mappedCatId) continue;
        const newSvc = await prisma.diagnosticService.create({
          data: {
            tenantId: created.tenant.id,
            categoryId: mappedCatId,
            name: svc.name,
            code: svc.code,
            sampleRequired: svc.sampleRequired,
            turnaroundTime: svc.turnaroundTime,
            price: svc.price,
            status: svc.status,
            instructions: svc.instructions,
            resultType: svc.resultType,
          },
        });

        const panelData = svc.panels
          .map((p) => {
            const mappedParamId = paramMap.get(p.parameterId);
            return mappedParamId
              ? { serviceId: newSvc.id, parameterId: mappedParamId, displayOrder: p.displayOrder }
              : null;
          })
          .filter((x): x is { serviceId: string; parameterId: string; displayOrder: number } => x !== null);

        if (panelData.length > 0) {
          await prisma.diagnosticPanel.createMany({ data: panelData });
        }
      }
    } catch {
      // Best-effort clone; ignore non-blocking errors
    }

    clearEntitlementsCache(created.tenant.id);

    res.status(201).json({
      success: true,
      data: {
        tenantId: created.tenant.id,
        tenantCode: created.tenant.code,
        hospitalId: created.hospital.id,
        hospitalName: created.hospital.name,
        branchId: created.branch.id,
        branchName: created.branch.name,
        adminEmail: input.adminEmail,
        presetId: preset.id,
        enabledModules: Array.from(enabledSet),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
