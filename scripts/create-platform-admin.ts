import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { MODULE_CATALOG } from '@enterprise-hms/modules';
import {
  ALL_PERMISSION_KEYS,
  STANDARD_ROLE_PERMISSIONS,
  expandRolePermissions,
} from '../apps/api/src/utils/standardRoles';

const rootEnv = path.resolve(__dirname, '../.env');
if (fs.existsSync(rootEnv)) {
  dotenv.config({ path: rootEnv });
} else {
  dotenv.config();
}

const prisma = new PrismaClient();

const DEMO_EMAILS = [
  'admin@demo.com',
  'doctor@demo.com',
  'nurse@demo.com',
  'reception@demo.com',
  'pharmacy@demo.com',
  'billing@demo.com',
];

function getArg(name: string): string | undefined {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  return undefined;
}

async function main() {
  const platformCode = (process.env.PLATFORM_TENANT_CODE || 'ATRIOWINGS-PLATFORM').trim();
  if (platformCode === 'DEMO-TENANT') {
    throw new Error('PLATFORM_TENANT_CODE cannot be DEMO-TENANT');
  }

  const adminEmail = (getArg('email') || process.env.PLATFORM_ADMIN_EMAIL || 'superadmin@atriowings.in').trim().toLowerCase();
  const rawPassword = getArg('password') || process.env.PLATFORM_ADMIN_PASSWORD || crypto.randomBytes(12).toString('base64url');
  const firstName = getArg('firstName') || 'Atriowings';
  const lastName = getArg('lastName') || 'SuperAdmin';

  // 1. Disable demo users, revoke their sessions, and deactivate DEMO-TENANT
  const demoUsers = await prisma.user.findMany({
    where: { email: { in: DEMO_EMAILS } },
    select: { id: true, email: true },
  });
  if (demoUsers.length > 0) {
    const demoUserIds = demoUsers.map((u) => u.id);
    await prisma.session.deleteMany({ where: { userId: { in: demoUserIds } } });
    await prisma.user.updateMany({
      where: { id: { in: demoUserIds } },
      data: { isActive: false },
    });
    console.log(`Disabled ${demoUsers.length} demo user accounts and cleared their sessions.`);
  }

  await prisma.tenant.updateMany({
    where: { code: 'DEMO-TENANT' },
    data: { isActive: false },
  });

  // 2. Ensure permission catalog exists
  const permissionMap: Record<string, string> = {};
  for (const key of ALL_PERMISSION_KEYS) {
    const dot = key.lastIndexOf('.');
    const category = key.slice(0, dot);
    const action = key.slice(dot + 1);
    const perm = await prisma.permission.upsert({
      where: { category_action: { category, action } },
      update: {},
      create: { category, action },
    });
    permissionMap[key] = perm.id;
  }

  // 3. Upsert real vendor platform tenant
  const tenant = await prisma.tenant.upsert({
    where: { code: platformCode },
    update: { isActive: true, name: 'Atriowings Platform (Provider)' },
    create: { code: platformCode, name: 'Atriowings Platform (Provider)', isActive: true },
  });

  // 4. Enable all catalog modules for platform tenant
  for (const mod of Object.values(MODULE_CATALOG)) {
    await prisma.tenantEntitlement.upsert({
      where: { tenantId_moduleId: { tenantId: tenant.id, moduleId: mod.id } },
      update: { enabled: true },
      create: { tenantId: tenant.id, moduleId: mod.id, enabled: true },
    });
  }

  // 5. Ensure platform hospital, main branch, and department exist
  let hospital = await prisma.hospital.findFirst({ where: { tenantId: tenant.id } });
  if (!hospital) {
    hospital = await prisma.hospital.create({
      data: {
        tenantId: tenant.id,
        name: 'Atriowings Platform HQ',
        legalName: 'Atriowings Healthcare Technologies',
        legalEntityName: 'Atriowings Healthcare Technologies',
        country: 'India',
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        verificationStatus: 'VERIFIED',
        isActive: true,
      },
    });
  }

  let branch = await prisma.branch.findFirst({ where: { hospitalId: hospital.id } });
  if (!branch) {
    branch = await prisma.branch.create({
      data: {
        hospitalId: hospital.id,
        name: 'Platform HQ',
        code: 'HQ-01',
        isActive: true,
      },
    });
  }

  let dept = await prisma.department.findFirst({ where: { branchId: branch.id } });
  if (!dept) {
    dept = await prisma.department.create({
      data: {
        branchId: branch.id,
        name: 'Administration',
        code: 'ADMIN',
        isActive: true,
      },
    });
  }

  // 6. Upsert roles + role permissions for platform tenant (also used as template for client hospitals)
  const roleMap: Record<string, string> = {};
  for (const [roleName, patterns] of Object.entries(STANDARD_ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: roleName } },
      update: { isSystem: roleName === 'Super Admin' || roleName === 'Hospital Admin' },
      create: {
        tenantId: tenant.id,
        name: roleName,
        description: `${roleName} role`,
        isSystem: roleName === 'Super Admin' || roleName === 'Hospital Admin',
      },
    });
    roleMap[roleName] = role.id;

    const expanded = expandRolePermissions(patterns);
    const permIds = expanded.map((k) => permissionMap[k]).filter(Boolean);
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    if (permIds.length > 0) {
      await prisma.rolePermission.createMany({
        data: permIds.map((permissionId) => ({ roleId: role.id, permissionId })),
        skipDuplicates: true,
      });
    }
  }

  // 7. Create/Update Super Admin user
  const passwordHash = await argon2.hash(rawPassword, {
    type: argon2.argon2id,
    memoryCost: 2 ** 16,
    timeCost: 3,
  });

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      tenantId: tenant.id,
      passwordHash,
      firstName,
      lastName,
      isActive: true,
    },
    create: {
      tenantId: tenant.id,
      email: adminEmail,
      passwordHash,
      firstName,
      lastName,
      isActive: true,
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: adminUser.id, roleId: roleMap['Super Admin'] } },
    update: {},
    create: { userId: adminUser.id, roleId: roleMap['Super Admin'] },
  });

  await prisma.staff.upsert({
    where: { userId: adminUser.id },
    update: { branchId: branch.id, departmentId: dept.id, isActive: true },
    create: {
      userId: adminUser.id,
      branchId: branch.id,
      departmentId: dept.id,
      designation: 'Platform Super Admin',
      isActive: true,
    },
  });

  console.log('--- PLATFORM TENANT & SUPER ADMIN READY ---');
  console.log(`PLATFORM_TENANT_CODE: ${tenant.code}`);
  console.log(`TENANT_ID:            ${tenant.id}`);
  console.log(`ADMIN_EMAIL:          ${adminEmail}`);
  console.log(`ADMIN_PASSWORD:       ${rawPassword}`);
  console.log(`MODULES_ENABLED:      ${Object.values(MODULE_CATALOG).length}`);
}

main()
  .catch((err) => {
    console.error('Failed to setup platform admin:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
