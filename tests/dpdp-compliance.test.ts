import { describe, it, expect, beforeAll, vi } from 'vitest';
import request from 'supertest';
import { app } from './apps/api/src/index';
import { prisma } from './packages/database/src/index';
import { authService } from './apps/api/src/services/authService';
import { errorHandler } from './apps/api/src/middleware/errorHandler';

describe('DPDP Act, 2023 & DPDP Rules, 2025 Compliance Controls', () => {
  let tenantAToken: string;
  let tenantBToken: string;
  let platformToken: string;

  let tenantAId: string;
  let hospitalAId: string;
  let adultPatientId: string;
  let minorPatientId: string;
  let consentId: string;
  let correctionRequestId: string;
  let erasureRequestId: string;
  let incidentId: string;

  beforeAll(async () => {
    const tenantA = await prisma.tenant.upsert({
      where: { code: 'TEST-TENANT-DPDP-A' },
      update: {},
      create: { name: 'DPDP Test Hospital A', code: 'TEST-TENANT-DPDP-A' },
    });
    tenantAId = tenantA.id;

    const tenantB = await prisma.tenant.upsert({
      where: { code: 'TEST-TENANT-DPDP-B' },
      update: {},
      create: { name: 'DPDP Test Hospital B', code: 'TEST-TENANT-DPDP-B' },
    });

    const platformTenant = await prisma.tenant.upsert({
      where: { code: 'ATRIOWINGS-PLATFORM' },
      update: {},
      create: { name: 'Atriowings Platform', code: 'ATRIOWINGS-PLATFORM' },
    });

    const hospitalA =
      (await prisma.hospital.findFirst({ where: { tenantId: tenantAId } })) ||
      (await prisma.hospital.create({
        data: {
          tenantId: tenantAId,
          name: 'City General Hospital A',
          email: 'privacy@citygenerala.org',
          phone: '9876543210',
        },
      }));
    hospitalAId = hospitalA.id;

    const userA = await prisma.user.create({
      data: {
        tenantId: tenantAId,
        email: `dpdp.admin.a.${Date.now()}@hospitala.org`,
        passwordHash: await authService.hashPassword('Password123!'),
        firstName: 'Anita',
        lastName: 'Rao',
      },
    });

    const userB = await prisma.user.create({
      data: {
        tenantId: tenantB.id,
        email: `dpdp.admin.b.${Date.now()}@hospitalb.org`,
        passwordHash: await authService.hashPassword('Password123!'),
        firstName: 'Vikram',
        lastName: 'Sen',
      },
    });

    const platformUser = await prisma.user.create({
      data: {
        tenantId: platformTenant.id,
        email: `dpdp.platform.${Date.now()}@atriowings.com`,
        passwordHash: await authService.hashPassword('Password123!'),
        firstName: 'Platform',
        lastName: 'Officer',
      },
    });

    const adultPatient = await prisma.patient.create({
      data: {
        tenantId: tenantAId,
        hospitalId: hospitalAId,
        mrn: `MRN-DPDP-A-${Date.now()}`,
        firstName: 'Ramesh',
        lastName: 'Kumar',
        dateOfBirth: new Date('1985-04-12'),
        gender: 'MALE',
        mobile: '9876501234',
        email: 'ramesh.old@example.com',
        aadhaarNumber: '123456789012',
      },
    });
    adultPatientId = adultPatient.id;

    const minorDob = new Date();
    minorDob.setFullYear(minorDob.getFullYear() - 10);
    const minorPatient = await prisma.patient.create({
      data: {
        tenantId: tenantAId,
        hospitalId: hospitalAId,
        mrn: `MRN-DPDP-M-${Date.now()}`,
        firstName: 'Aarav',
        lastName: 'Kumar',
        dateOfBirth: minorDob,
        gender: 'MALE',
        mobile: '9876501234',
      },
    });
    minorPatientId = minorPatient.id;

    tenantAToken = authService.generateAccessToken({
      userId: userA.id,
      tenantId: tenantAId,
      email: userA.email,
      roles: ['Hospital Admin'],
      permissions: ['settings.update', 'patients.read', 'patients.update'],
      hospitalId: hospitalAId,
    });

    tenantBToken = authService.generateAccessToken({
      userId: userB.id,
      tenantId: tenantB.id,
      email: userB.email,
      roles: ['Hospital Admin'],
      permissions: ['settings.update', 'patients.read', 'patients.update'],
    });

    platformToken = authService.generateAccessToken({
      userId: platformUser.id,
      tenantId: platformTenant.id,
      email: platformUser.email,
      roles: ['Platform Super Admin'],
      permissions: ['platform.*'],
    });
  });

  it('1. Auto-initializes and publishes versioned hospital privacy notice (DPDP Sec. 5)', async () => {
    const getRes = await request(app)
      .get('/api/v1/privacy/notice')
      .set('Authorization', `Bearer ${tenantAToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.notice.version).toBe('1.0');
    expect(getRes.body.data.purposes.length).toBeGreaterThanOrEqual(3);

    const putRes = await request(app)
      .put('/api/v1/privacy/notice')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        version: '2.0',
        title: 'City General Hospital Privacy Notice v2',
        summary: 'Updated plain-language privacy notice explaining care and optional purposes.',
        dataCategories: getRes.body.data.notice.dataCategories,
        purposes: getRes.body.data.notice.purposes,
        sharingRecipients: getRes.body.data.notice.sharingRecipients,
        privacyOfficerName: 'Dr Meera Nair',
        privacyOfficerEmail: 'dpo@citygenerala.org',
        grievanceOfficerName: 'Suresh Iyer',
        grievanceOfficerEmail: 'grievance@citygenerala.org',
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data.version).toBe('2.0');
  });

  it('2. Records consent with notice version and supports easy withdrawal (DPDP Sec. 6)', async () => {
    const grantRes = await request(app)
      .post('/api/v1/privacy/consents')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        patientId: adultPatientId,
        purposeCode: 'TELEMEDICINE',
        noticeVersion: '2.0',
        legalBasis: 'CONSENT',
        collectionMethod: 'PORTAL',
      });
    expect(grantRes.status).toBe(201);
    expect(grantRes.body.data.status).toBe('GRANTED');
    consentId = grantRes.body.data.id;

    const withdrawRes = await request(app)
      .post(`/api/v1/privacy/consents/${consentId}/withdraw`)
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({ reason: 'Patient opted out of teleconsultation' });
    expect(withdrawRes.status).toBe(200);
    expect(withdrawRes.body.data.status).toBe('REVOKED');
    expect(withdrawRes.body.data.withdrawnAt).toBeTruthy();
  });

  it('3. Enforces verifiable guardian consent for minors under 18 (DPDP Sec. 9)', async () => {
    const blockedRes = await request(app)
      .post('/api/v1/privacy/consents')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        patientId: minorPatientId,
        purposeCode: 'PATIENT_FEEDBACK',
        noticeVersion: '2.0',
        legalBasis: 'CONSENT',
        collectionMethod: 'RECEPTION',
        guardianVerified: false,
      });
    expect(blockedRes.status).toBe(400);
    expect(blockedRes.body.error.code).toBe('GUARDIAN_CONSENT_REQUIRED');

    const allowedRes = await request(app)
      .post('/api/v1/privacy/consents')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        patientId: minorPatientId,
        purposeCode: 'PATIENT_FEEDBACK',
        noticeVersion: '2.0',
        legalBasis: 'CONSENT',
        collectionMethod: 'GUARDIAN_VERIFIED',
        guardianVerified: true,
        guardianName: 'Ramesh Kumar',
        guardianRelation: 'Father',
      });
    expect(allowedRes.status).toBe(201);
    expect(allowedRes.body.data.guardianVerified).toBe(true);
  });

  it('4. Exports Data Principal summary with masked Aadhaar (DPDP Sec. 11)', async () => {
    const res = await request(app)
      .get(`/api/v1/privacy/patients/${adultPatientId}/export`)
      .set('Authorization', `Bearer ${tenantAToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.personalInformation.aadhaarMasked).toBe('XXXX-XXXX-9012');
    expect(res.body.data.personalInformation.aadhaarNumber).toBeUndefined();
  });

  it('5. Creates correction request with 90-day SLA and updates patient record after verification (Sec. 12 & Rule 14)', async () => {
    const createRes = await request(app)
      .post('/api/v1/privacy/requests')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        patientId: adultPatientId,
        requestType: 'CORRECTION',
        requesterName: 'Ramesh Kumar',
        requesterContact: '9876501234',
        requesterRelation: 'SELF',
        description: 'Please update my email address.',
      });
    expect(createRes.status).toBe(201);
    correctionRequestId = createRes.body.data.id;

    const createdAt = new Date(createRes.body.data.createdAt).getTime();
    const dueAt = new Date(createRes.body.data.dueAt).getTime();
    const diffDays = Math.round((dueAt - createdAt) / (1000 * 60 * 60 * 24));
    expect(diffDays).toBe(90);

    const resolveRes = await request(app)
      .put(`/api/v1/privacy/requests/${correctionRequestId}/resolve`)
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        identityVerified: true,
        action: 'CORRECTION',
        resolutionNotes: 'Verified Aadhaar last 4 digits and updated email.',
        correctionFields: { email: 'ramesh.updated@example.com' },
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.status).toBe('COMPLETED');
  });

  it('6. Blocks erasure of core clinical records when statutory retention applies (DPDP Sec. 12(3) & 8(7))', async () => {
    await request(app)
      .get('/api/v1/privacy/retention-policies')
      .set('Authorization', `Bearer ${tenantAToken}`);

    const createRes = await request(app)
      .post('/api/v1/privacy/requests')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        patientId: adultPatientId,
        requestType: 'ERASURE',
        requesterName: 'Ramesh Kumar',
        requesterContact: '9876501234',
        requesterRelation: 'SELF',
        description: 'Requesting deletion of all my hospital records.',
      });
    expect(createRes.status).toBe(201);
    erasureRequestId = createRes.body.data.id;

    const resolveRes = await request(app)
      .put(`/api/v1/privacy/requests/${erasureRequestId}/resolve`)
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        identityVerified: true,
        action: 'ERASURE',
        resolutionNotes: 'Evaluated against statutory clinical retention rules.',
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.status).toBe('REJECTED_RETENTION');
    expect(resolveRes.body.data.retentionHoldReason).toBeTruthy();
  });

  it('7. Enforces strict tenant isolation across hospital privacy endpoints', async () => {
    const exportRes = await request(app)
      .get(`/api/v1/privacy/patients/${adultPatientId}/export`)
      .set('Authorization', `Bearer ${tenantBToken}`);
    expect(exportRes.status).toBe(404);

    const listRes = await request(app)
      .get('/api/v1/privacy/requests')
      .set('Authorization', `Bearer ${tenantBToken}`);
    expect(listRes.status).toBe(200);
    const leaked = (listRes.body.data as Array<{ id: string }>).some((r) => r.id === correctionRequestId);
    expect(leaked).toBe(false);
  });

  it('8. Redacts raw error objects and PII from server console error logs', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const req: any = { method: 'POST', originalUrl: '/api/v1/patients', id: 'req-dpdp-1' };
    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    const next = vi.fn();

    errorHandler(
      new Error('Unexpected failure for Aadhaar 123456789012 and email secret.patient@example.com'),
      req,
      res,
      next
    );

    expect(spy).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(spy.mock.calls[0]);
    expect(logged).not.toContain('123456789012');
    expect(logged).not.toContain('secret.patient@example.com');
    spy.mockRestore();
  });

  it('9. Tracks 72h Rule 7 breach notifications, Subprocessor register, and Customer DPAs on Platform Admin', async () => {
    const incRes = await request(app)
      .post('/api/v1/platform-admin/privacy/incidents')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        tenantId: tenantAId,
        title: 'Unauthorized API token reuse test alert',
        description: 'Simulated suspicious token usage detected and revoked immediately.',
        severity: 'HIGH',
        affectedIndividualsCount: 1,
        affectedDataCategories: ['Contact Metadata'],
      });
    expect(incRes.status).toBe(201);
    incidentId = incRes.body.data.id;

    const detected = new Date(incRes.body.data.detectedAt).getTime();
    const dpbDue = new Date(incRes.body.data.dpbNotificationDueAt).getTime();
    expect(Math.round((dpbDue - detected) / (1000 * 60 * 60))).toBe(72);

    const notifyRes = await request(app)
      .put(`/api/v1/platform-admin/privacy/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${platformToken}`)
      .send({ notifyHospital: true, notifyDpb: true, status: 'NOTIFIED' });
    expect(notifyRes.status).toBe(200);
    expect(notifyRes.body.data.hospitalNotifiedAt).toBeTruthy();
    expect(notifyRes.body.data.dpbNotifiedAt).toBeTruthy();

    const spRes = await request(app)
      .post('/api/v1/platform-admin/privacy/subprocessors')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        name: 'Neon Managed PostgreSQL',
        category: 'DATABASE',
        purpose: 'Tenant-isolated clinical & administrative relational storage',
        dataShared: 'Encrypted hospital records',
        processingLocation: 'AWS ap-south-1 / Configured Region',
        dpaStatus: 'ACTIVE',
        retentionPractice: 'Deleted upon tenant offboarding',
        transferSafeguards: 'TLS 1.3 + AES-256 + Signed DPA',
      });
    expect(spRes.status).toBe(201);

    const dpaRes = await request(app)
      .put(`/api/v1/platform-admin/privacy/dpa/${tenantAId}`)
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        dpaVersion: '1.0',
        status: 'ACTIVE',
        signedByHospitalName: 'Dr Meera Nair',
        signedByAtriowingsName: 'Atriowings Privacy Officer',
        permittedPurposes: 'Hosting and processing hospital patient records strictly under fiduciary instructions.',
        subprocessorsApproved: true,
      });
    expect(dpaRes.status).toBe(200);
    expect(dpaRes.body.data.status).toBe('ACTIVE');
  });
});
