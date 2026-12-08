import 'dotenv/config';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../apps/api/src/index';
import { prisma } from '../packages/database/src/index';
import { authService } from '../apps/api/src/services/authService';
import { PLATFORM_TENANT_CODE } from '../apps/api/src/utils/platformTenant';

async function main() {
  const suffix = Date.now().toString().slice(-6);
  const platformAdminEmail = `plat-test-${suffix}@atriowings.demo`;
  const hospACode = `HOSPA-${suffix}`;
  const hospBCode = `CLINICB-${suffix}`;
  const hospAEmail = `admin-a-${suffix}@test.org`;
  const hospBEmail = `admin-b-${suffix}@test.org`;
  const testPassword = 'Password123!';

  let platformToken = '';
  let hospitalAToken = '';
  let hospitalBToken = '';
  let hospitalATenantId = '';
  let hospitalBTenantId = '';
  let hospitalAPatientId = '';

  const platTenant = await (prisma.tenant as any).upsert({
    where: { code: PLATFORM_TENANT_CODE },
    update: { isActive: true, status: 'ACTIVE', organizationType: 'PLATFORM' },
    create: {
      name: 'Atriowings Platform',
      code: PLATFORM_TENANT_CODE,
      isActive: true,
      status: 'ACTIVE',
      organizationType: 'PLATFORM',
    },
  });

  const platRole = await prisma.role.upsert({
    where: { tenantId_name: { tenantId: platTenant.id, name: 'Platform Super Admin' } },
    update: { isSystem: true },
    create: { tenantId: platTenant.id, name: 'Platform Super Admin', isSystem: true },
  });

  const hash = await authService.hashPassword(testPassword);
  const platUser = await prisma.user.create({
    data: {
      tenantId: platTenant.id,
      email: platformAdminEmail,
      passwordHash: hash,
      firstName: 'Platform',
      lastName: 'Tester',
      isActive: true,
    },
  });
  await prisma.userRole.create({ data: { userId: platUser.id, roleId: platRole.id } });

  try {
    // 1. Platform Admin Login
    const r1 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: platformAdminEmail, password: testPassword });
    assert.equal(r1.status, 200);
    assert.equal(r1.body.data.user.isPlatformTenant, true);
    platformToken = r1.body.data.accessToken;
    console.log('✓ 1. Platform Super Admin login + isPlatformTenant=true');

    // 2. Unauthenticated platform & tenants endpoints blocked
    const r2a = await request(app).get('/api/v1/tenants');
    assert.equal(r2a.status, 401);
    const r2b = await request(app).get('/api/v1/platform-admin/overview');
    assert.equal(r2b.status, 401);
    console.log('✓ 2. Unauthenticated requests to /tenants & /platform-admin/overview return 401');

    // 3. Onboard Hospital A with Pharmacy (auto-enabling Inventory) + Ed25519 license
    const expiry = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
    const r3 = await request(app)
      .post('/api/v1/platform-admin/customers/onboard')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        organizationName: 'Alpha Care Hospital',
        organizationType: 'HOSPITAL',
        customerCode: hospACode,
        contactPerson: 'Dr. Alpha',
        contactEmail: `contact-a-${suffix}@test.org`,
        contactPhone: '9876543210',
        address: '100 Main Road, Anna Nagar',
        country: 'India',
        state: 'Tamil Nadu',
        city: 'Chennai',
        postalCode: '600040',
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        hospitalName: 'Alpha Care Main',
        branches: [{ name: 'Main Campus', code: 'MAIN-01' }],
        modules: ['patients', 'pharmacy'],
        adminFirstName: 'Alpha',
        adminLastName: 'Admin',
        adminEmail: hospAEmail,
        adminPassword: testPassword,
        licenseExpiryDate: expiry,
        gracePeriodDays: 14,
        activateImmediately: true,
      });
    assert.equal(r3.status, 201);
    assert.ok(r3.body.data.enabledModules.includes('pharmacy'));
    assert.ok(r3.body.data.enabledModules.includes('inventory'));
    assert.equal(r3.body.data.license.status, 'VALID');
    hospitalATenantId = r3.body.data.tenantId;
    console.log('✓ 3. Hospital A onboarded with auto-resolved dependencies & valid Ed25519 license');

    // 4. Duplicate customerCode rejected (409)
    const r4 = await request(app)
      .post('/api/v1/platform-admin/customers/onboard')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        organizationName: 'Dup Hospital',
        organizationType: 'HOSPITAL',
        customerCode: hospACode,
        contactPerson: 'Dr. Dup',
        contactEmail: `dup-${suffix}@test.org`,
        contactPhone: '9876543211',
        address: '101 Main Road, Anna Nagar',
        country: 'India',
        state: 'Tamil Nadu',
        city: 'Chennai',
        hospitalName: 'Dup Hospital',
        branches: [{ name: 'Main', code: 'M1' }],
        modules: ['patients'],
        adminFirstName: 'Dup',
        adminLastName: 'Admin',
        adminEmail: `dup-admin-${suffix}@test.org`,
        adminPassword: testPassword,
        licenseExpiryDate: expiry,
      });
    assert.equal(r4.status, 409);
    console.log('✓ 4. Duplicate customerCode rejected with 409');

    // 5. Onboard Clinic B (OPD & Scheduling only, no Pharmacy)
    const r5 = await request(app)
      .post('/api/v1/platform-admin/customers/onboard')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        organizationName: 'Beta Clinic',
        organizationType: 'CLINIC',
        customerCode: hospBCode,
        contactPerson: 'Dr. Beta',
        contactEmail: `contact-b-${suffix}@test.org`,
        contactPhone: '9876543212',
        address: '200 Park Street, Adyar',
        country: 'India',
        state: 'Tamil Nadu',
        city: 'Chennai',
        hospitalName: 'Beta Outpatient Clinic',
        branches: [{ name: 'Adyar Clinic', code: 'ADYAR-01' }],
        modules: ['patients', 'opd', 'scheduling'],
        adminFirstName: 'Beta',
        adminLastName: 'Admin',
        adminEmail: hospBEmail,
        adminPassword: testPassword,
        licenseExpiryDate: expiry,
      });
    assert.equal(r5.status, 201);
    assert.ok(!r5.body.data.enabledModules.includes('pharmacy'));
    hospitalBTenantId = r5.body.data.tenantId;
    console.log('✓ 5. Clinic B onboarded without Pharmacy');

    // 6. Hospital A & Clinic B Admins log in with isPlatformTenant=false and are blocked from platform endpoints
    const r6a = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: hospAEmail, password: testPassword });
    assert.equal(r6a.status, 200);
    assert.equal(r6a.body.data.user.isPlatformTenant, false);
    hospitalAToken = r6a.body.data.accessToken;

    const r6b = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: hospBEmail, password: testPassword });
    assert.equal(r6b.status, 200);
    assert.equal(r6b.body.data.user.isPlatformTenant, false);
    hospitalBToken = r6b.body.data.accessToken;

    const r6p1 = await request(app)
      .get('/api/v1/platform-admin/overview')
      .set('Authorization', `Bearer ${hospitalAToken}`);
    assert.equal(r6p1.status, 403);
    const r6p2 = await request(app)
      .get('/api/v1/tenants')
      .set('Authorization', `Bearer ${hospitalAToken}`);
    assert.equal(r6p2.status, 403);
    console.log('✓ 6. Hospital Admin has isPlatformTenant=false and receives 403 on platform endpoints');

    // 7. Module enforcement: Clinic B blocked from Pharmacy
    const r7 = await request(app)
      .get('/api/v1/pharmacy/dispensings')
      .set('Authorization', `Bearer ${hospitalBToken}`);
    assert.equal(r7.status, 404);
    console.log('✓ 7. Disabled module returns 404 MODULE_NOT_ENABLED');

    // 8. Tenant isolation: Hospital A patient inaccessible to Clinic B
    const r8a = await request(app)
      .post('/api/v1/patients')
      .set('Authorization', `Bearer ${hospitalAToken}`)
      .send({
        firstName: 'Ravi',
        lastName: 'Shankar',
        dateOfBirth: '1990-05-15',
        gender: 'MALE',
        mobile: '9876501234',
        address: '12 Lake View Road, Nungambakkam',
        city: 'Chennai',
        postalCode: '600034',
        emergencyContactName: 'Lakshmi Shankar',
        emergencyContactPhone: '9876501235',
        emergencyRelationship: 'SPOUSE',
        hasKnownAllergies: false,
      });
    assert.equal(r8a.status, 201);
    hospitalAPatientId = r8a.body.data.id;

    const r8b = await request(app)
      .get(`/api/v1/patients/${hospitalAPatientId}`)
      .set('Authorization', `Bearer ${hospitalBToken}`);
    assert.equal(r8b.status, 404);
    console.log('✓ 8. Cross-tenant patient lookup by ID returns 404');

    // 9. Suspend & Reactivate lifecycle
    const r9s = await request(app)
      .post(`/api/v1/platform-admin/customers/${hospitalATenantId}/suspend`)
      .set('Authorization', `Bearer ${platformToken}`)
      .send({ reason: 'Test suspension' });
    assert.equal(r9s.status, 200);

    const r9b1 = await request(app)
      .get('/api/v1/patients')
      .set('Authorization', `Bearer ${hospitalAToken}`);
    assert.equal(r9b1.status, 403);

    const r9b2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: hospAEmail, password: testPassword });
    assert.equal(r9b2.status, 403);

    const r9a = await request(app)
      .post(`/api/v1/platform-admin/customers/${hospitalATenantId}/activate`)
      .set('Authorization', `Bearer ${platformToken}`);
    assert.equal(r9a.status, 200);

    const r9ok = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: hospAEmail, password: testPassword });
    assert.equal(r9ok.status, 200);
    console.log('✓ 9. Tenant suspend blocks existing JWTs & logins; activate restores access');

    // 10. License revoke & renew
    const r10rev = await request(app)
      .put(`/api/v1/platform-admin/customers/${hospitalATenantId}/license`)
      .set('Authorization', `Bearer ${platformToken}`)
      .send({ expiresAt: expiry, revoke: true, revokeReason: 'Test revoke' });
    assert.equal(r10rev.status, 200);
    assert.equal(r10rev.body.data.status, 'REVOKED');

    const r10read = await request(app)
      .get('/api/v1/patients')
      .set('Authorization', `Bearer ${hospitalAToken}`);
    assert.equal(r10read.status, 200);

    const r10write = await request(app)
      .post('/api/v1/patients')
      .set('Authorization', `Bearer ${hospitalAToken}`)
      .send({
        firstName: 'Test',
        lastName: 'Blocked',
        dateOfBirth: '1990-01-01',
        gender: 'MALE',
        mobile: '9876509999',
        address: '123 Test Street, Chennai',
        city: 'Chennai',
        postalCode: '600001',
        emergencyContactName: 'Test Contact',
        emergencyContactPhone: '9876509998',
        emergencyRelationship: 'SPOUSE',
        hasKnownAllergies: false,
      });
    assert.equal(r10write.status, 403);

    const r10ren = await request(app)
      .put(`/api/v1/platform-admin/customers/${hospitalATenantId}/license`)
      .set('Authorization', `Bearer ${platformToken}`)
      .send({ expiresAt: expiry, revoke: false });
    assert.equal(r10ren.status, 200);
    assert.equal(r10ren.body.data.status, 'VALID');
    console.log('✓ 10. Revoked license enforces read-only mode (200 GET, 403 POST); renewal restores writes');

    // 11. Demo status & demo login
    const r11 = await request(app).get('/api/v1/auth/demo-status');
    assert.equal(r11.status, 200);
    assert.equal(r11.body.data.enabled, true);
    const types = r11.body.data.options.map((o: any) => o.type);
    assert.ok(types.includes('platform_admin'));
    assert.ok(types.includes('hospital_admin'));
    console.log('✓ 11. Demo status exposes both platform_admin and hospital_admin experiences');

    console.log('\nALL 11 PLATFORM SUPER ADMIN INTEGRATION CHECKS PASSED!');
  } finally {
    await prisma.session.deleteMany({ where: { user: { email: platformAdminEmail } } }).catch(() => {});
    await prisma.userRole.deleteMany({ where: { user: { email: platformAdminEmail } } }).catch(() => {});
    await prisma.user.deleteMany({ where: { email: platformAdminEmail } }).catch(() => {});
  }
}

main()
  .catch((err) => {
    console.error('TEST FAILED:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
