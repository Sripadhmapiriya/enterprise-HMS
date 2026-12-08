import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { authenticateToken, requirePermission } from '../middleware/auth';
import { AppError } from '../utils/errors';
import {
  calculateAgeFromDob,
  maskAadhaar,
  sanitizeText,
  personNameSchema,
  emailSchema,
} from '@enterprise-hms/types';

const router = Router();
router.use(authenticateToken);

const DEFAULT_DATA_CATEGORIES = [
  'Patient identity & demographics (name, DOB, gender, mobile, address)',
  'Clinical records (vitals, diagnoses, allergies, prescriptions, lab & radiology reports)',
  'Emergency contact & guardian details (for minors under 18)',
  'Billing, payment & insurance claim records',
];

const DEFAULT_PURPOSES = [
  {
    code: 'HEALTHCARE_DELIVERY',
    name: 'Clinical Care & Treatment',
    description: 'Providing outpatient, inpatient, emergency, diagnostic, and pharmacy care.',
    legalBasis: 'MEDICAL_EMERGENCY',
    isMandatoryForCare: true,
  },
  {
    code: 'BILLING_INSURANCE',
    name: 'Billing & Statutory Accounting',
    description: 'Generating invoices, receipts, GST records, and insurance claims.',
    legalBasis: 'LEGAL_OBLIGATION',
    isMandatoryForCare: true,
  },
  {
    code: 'TELEMEDICINE',
    name: 'Teleconsultation',
    description: 'Conducting remote video consultations with your explicit consent.',
    legalBasis: 'CONSENT',
    isMandatoryForCare: false,
  },
  {
    code: 'PATIENT_FEEDBACK',
    name: 'Quality Feedback & Service Improvement',
    description: 'Collecting optional post-visit satisfaction ratings (never required for care).',
    legalBasis: 'CONSENT',
    isMandatoryForCare: false,
  },
];

const DEFAULT_RETENTION_POLICIES = [
  {
    category: 'CLINICAL_RECORDS',
    purpose: 'Continuity of medical care and medico-legal statutory retention',
    retentionDays: 3650,
    legalBasis: 'LEGAL_OBLIGATION',
    statutoryReference: 'Clinical Establishments / IMC Guidelines (10 years)',
    autoAnonymize: false,
  },
  {
    category: 'PRESCRIPTIONS',
    purpose: 'Pharmacy dispensing audit and clinical safety history',
    retentionDays: 1825,
    legalBasis: 'LEGAL_OBLIGATION',
    statutoryReference: 'Drugs and Cosmetics Rules / Hospital Policy (5 years)',
    autoAnonymize: false,
  },
  {
    category: 'BILLING_ACCOUNTING',
    purpose: 'Taxation, GST, and financial audit compliance',
    retentionDays: 2920,
    legalBasis: 'LEGAL_OBLIGATION',
    statutoryReference: 'Income Tax Act & GST Act (8 years)',
    autoAnonymize: false,
  },
  {
    category: 'VOICE_TRANSCRIPTS',
    purpose: 'Temporary clinician dictation draft only; not retained as raw audio',
    retentionDays: 1,
    legalBasis: 'CONSENT',
    statutoryReference: 'DPDP Act Section 8(7) Data Minimisation',
    autoAnonymize: true,
  },
];

// ==========================================
// 1. PRIVACY NOTICE & PROCESSING PURPOSES
// ==========================================

router.get('/notice', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    let notice = await req.prismaTenant.privacyNotice.findFirst({
      where: { isActive: true },
      orderBy: { publishedAt: 'desc' },
    });

    if (!notice) {
      const hospital = await req.prismaTenant.hospital.findFirst({
        where: { tenantId },
        select: { id: true, name: true, email: true, phone: true },
      });
      notice = await req.prismaTenant.privacyNotice.create({
        data: {
          hospitalId: hospital?.id || null,
          version: '1.0',
          title: `${hospital?.name || 'Hospital'} Patient Privacy Notice (DPDP Act 2023)`,
          summary:
            'We collect and process only the personal and clinical data required to deliver safe medical care, fulfill statutory obligations, and support optional services you explicitly consent to.',
          dataCategories: DEFAULT_DATA_CATEGORIES,
          purposes: DEFAULT_PURPOSES,
          sharingRecipients: [
            'Treating clinicians, nursing, diagnostic & pharmacy staff',
            'Atriowings (Data Processor hosting the HMS)',
            'Authorized insurers / TPAs (only when you opt for insurance billing)',
          ],
          privacyOfficerName: 'Hospital Privacy Officer',
          privacyOfficerEmail: hospital?.email || 'privacy@hospital.org',
          grievanceOfficerName: 'Grievance Redressal Officer',
          grievanceOfficerEmail: hospital?.email || 'grievance@hospital.org',
          grievanceOfficerPhone: hospital?.phone || null,
          isActive: true,
        },
      });
    }

    let purposes = await req.prismaTenant.dataProcessingPurpose.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    if (purposes.length === 0) {
      for (const p of DEFAULT_PURPOSES) {
        await req.prismaTenant.dataProcessingPurpose.upsert({
          where: { tenantId_code: { tenantId, code: p.code } },
          update: {},
          create: { ...p, tenantId },
        });
      }
      purposes = await req.prismaTenant.dataProcessingPurpose.findMany({
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
      });
    }

    res.json({ success: true, data: { notice, purposes } });
  } catch (err) {
    next(err);
  }
});

const PublishNoticeSchema = z.object({
  version: z.string().trim().min(1),
  title: z.string().trim().min(3),
  summary: z.string().trim().min(10),
  dataCategories: z.array(z.string().trim().min(1)).min(1),
  purposes: z.array(z.any()).min(1),
  sharingRecipients: z.array(z.string().trim().min(1)).min(1),
  privacyOfficerName: personNameSchema('Privacy officer name'),
  privacyOfficerEmail: emailSchema('Privacy officer email'),
  grievanceOfficerName: personNameSchema('Grievance officer name'),
  grievanceOfficerEmail: emailSchema('Grievance officer email'),
  grievanceOfficerPhone: z.string().optional(),
});

router.put('/notice', requirePermission('settings.update'), async (req, res, next) => {
  try {
    const input = PublishNoticeSchema.parse(req.body);
    await req.prismaTenant.privacyNotice.updateMany({
      where: { isActive: true },
      data: { isActive: false },
    });
    const created = await req.prismaTenant.privacyNotice.create({
      data: {
        hospitalId: req.hospitalId || null,
        ...input,
        isActive: true,
        publishedAt: new Date(),
      },
    });
    await req.prismaTenant.auditLog.create({
      data: {
        userId: req.user?.userId,
        action: 'PRIVACY_NOTICE_PUBLISHED',
        entity: 'PrivacyNotice',
        entityId: created.id,
        after: { version: created.version, title: created.title },
      },
    });
    res.json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 2. CONSENT MANAGEMENT & GUARDIAN SAFEGUARDS (SEC 6 & 9)
// ==========================================

const RecordConsentSchema = z.object({
  patientId: z.string().min(1),
  purposeCode: z.string().trim().min(1),
  consentType: z.string().trim().optional(),
  noticeVersion: z.string().trim().min(1),
  legalBasis: z.enum(['CONSENT', 'MEDICAL_EMERGENCY', 'LEGAL_OBLIGATION', 'LEGITIMATE_USE']).default('CONSENT'),
  collectionMethod: z.enum(['PORTAL', 'RECEPTION', 'GUARDIAN_VERIFIED']).default('RECEPTION'),
  guardianVerified: z.boolean().optional().default(false),
  guardianName: z.string().optional(),
  guardianRelation: z.string().optional(),
  notes: z.string().optional(),
});

router.post('/consents', requirePermission('patients.update'), async (req, res, next) => {
  try {
    const input = RecordConsentSchema.parse(req.body);
    const patient = await req.prismaTenant.patient.findFirst({
      where: { id: input.patientId },
      select: { id: true, dateOfBirth: true },
    });
    if (!patient) throw AppError.notFound('Patient not found');

    const age = calculateAgeFromDob(patient.dateOfBirth);
    if (age !== null && age < 18 && input.legalBasis === 'CONSENT') {
      if (!input.guardianVerified || !input.guardianName?.trim() || !input.guardianRelation?.trim()) {
        throw AppError.badRequest(
          'Verifiable parent or lawful guardian consent (guardianVerified, guardianName, guardianRelation) is required for minors under 18.',
          'GUARDIAN_CONSENT_REQUIRED'
        );
      }
    }

    const consent = await req.prismaTenant.patientConsent.create({
      data: {
        patientId: patient.id,
        consentType: input.consentType || input.purposeCode,
        purposeCode: input.purposeCode,
        noticeVersion: input.noticeVersion,
        legalBasis: input.legalBasis,
        collectionMethod: input.collectionMethod,
        status: 'GRANTED',
        guardianVerified: Boolean(input.guardianVerified),
        guardianName: input.guardianName ? sanitizeText(input.guardianName) : null,
        guardianRelation: input.guardianRelation ? sanitizeText(input.guardianRelation) : null,
        notes: input.notes ? sanitizeText(input.notes) : null,
      },
    });

    await req.prismaTenant.auditLog.create({
      data: {
        userId: req.user?.userId,
        action: 'DPDP_CONSENT_GRANTED',
        entity: 'PatientConsent',
        entityId: consent.id,
        after: {
          patientId: patient.id,
          purposeCode: input.purposeCode,
          noticeVersion: input.noticeVersion,
          legalBasis: input.legalBasis,
          guardianVerified: Boolean(input.guardianVerified),
        },
      },
    });

    res.status(201).json({ success: true, data: consent });
  } catch (err) {
    next(err);
  }
});

router.post('/consents/:id/withdraw', requirePermission('patients.update'), async (req, res, next) => {
  try {
    const existing = await req.prismaTenant.patientConsent.findFirst({
      where: { id: req.params.id },
    });
    if (!existing) throw AppError.notFound('Consent record not found');

    const reason = sanitizeText(req.body?.reason || 'Withdrawn by Data Principal');
    const updated = await req.prismaTenant.patientConsent.update({
      where: { id: existing.id },
      data: {
        status: 'REVOKED',
        withdrawnAt: new Date(),
        withdrawalReason: reason,
      },
    });

    await req.prismaTenant.auditLog.create({
      data: {
        userId: req.user?.userId,
        action: 'DPDP_CONSENT_WITHDRAWN',
        entity: 'PatientConsent',
        entityId: updated.id,
        after: { patientId: existing.patientId, purposeCode: existing.purposeCode, reason },
      },
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/patients/:patientId/consents', requirePermission('patients.read'), async (req, res, next) => {
  try {
    const consents = await req.prismaTenant.patientConsent.findMany({
      where: { patientId: req.params.patientId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: consents });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 3. DATA PRINCIPAL RIGHTS & GRIEVANCES (RULE 14 - 90 DAYS SLA)
// ==========================================

const CreateRequestSchema = z.object({
  patientId: z.string().optional(),
  requestType: z.enum(['ACCESS', 'CORRECTION', 'ERASURE', 'GRIEVANCE', 'WITHDRAWAL', 'NOMINATION']),
  requesterName: personNameSchema('Requester name'),
  requesterContact: z.string().trim().min(3),
  requesterRelation: z.enum(['SELF', 'GUARDIAN', 'AUTHORIZED_REP', 'NOMINEE']).default('SELF'),
  identityVerified: z.boolean().default(false),
  description: z.string().trim().min(5, 'Please describe your request (at least 5 characters)'),
});

router.post('/requests', async (req, res, next) => {
  try {
    const input = CreateRequestSchema.parse(req.body);
    if (input.patientId) {
      const p = await req.prismaTenant.patient.findFirst({ where: { id: input.patientId } });
      if (!p) throw AppError.notFound('Patient not found');
    }

    const requestNumber = `DPR-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomInt(1000, 10000)}`;
    const dueAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000); // Rule 14 max 90 days

    const created = await req.prismaTenant.dataPrincipalRequest.create({
      data: {
        hospitalId: req.hospitalId || null,
        patientId: input.patientId || null,
        requestNumber,
        requestType: input.requestType,
        requesterName: input.requesterName,
        requesterContact: sanitizeText(input.requesterContact),
        requesterRelation: input.requesterRelation,
        identityVerified: input.identityVerified,
        description: sanitizeText(input.description),
        status: 'SUBMITTED',
        dueAt,
      },
    });

    await req.prismaTenant.auditLog.create({
      data: {
        userId: req.user?.userId,
        action: 'DATA_PRINCIPAL_REQUEST_SUBMITTED',
        entity: 'DataPrincipalRequest',
        entityId: created.id,
        after: { requestNumber, requestType: input.requestType, dueAt },
      },
    });

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.get('/requests', requirePermission('settings.update'), async (req, res, next) => {
  try {
    const status = req.query.status as string | undefined;
    const requests = await req.prismaTenant.dataPrincipalRequest.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: requests });
  } catch (err) {
    next(err);
  }
});

router.get('/patients/:patientId/export', requirePermission('patients.read'), async (req, res, next) => {
  try {
    const patient: any = await req.prismaTenant.patient.findFirst({
      where: { id: req.params.patientId },
      include: {
        consents: true,
        allergies: true,
        emergencyContacts: true,
      },
    });
    if (!patient) throw AppError.notFound('Patient not found');

    await req.prismaTenant.auditLog.create({
      data: {
        userId: req.user?.userId,
        action: 'DATA_PRINCIPAL_ACCESS_EXPORT',
        entity: 'Patient',
        entityId: patient.id,
      },
    });

    res.json({
      success: true,
      data: {
        personalInformation: {
          mrn: patient.mrn,
          firstName: patient.firstName,
          lastName: patient.lastName,
          dateOfBirth: patient.dateOfBirth,
          gender: patient.gender,
          mobile: patient.mobile,
          email: patient.email,
          address: patient.address,
          city: patient.city,
          postalCode: patient.postalCode,
          aadhaarMasked: patient.aadhaarNumber ? maskAadhaar(patient.aadhaarNumber) : null,
        },
        emergencyContacts: patient.emergencyContacts,
        allergies: patient.allergies,
        consents: patient.consents,
      },
    });
  } catch (err) {
    next(err);
  }
});

const ResolveRequestSchema = z.object({
  identityVerified: z.boolean(),
  action: z.enum(['COMPLETE', 'CORRECTION', 'ERASURE', 'ESCALATE']),
  resolutionNotes: z.string().trim().min(5),
  correctionFields: z
    .object({
      email: z.string().optional(),
      address: z.string().optional(),
      city: z.string().optional(),
    })
    .optional(),
});

router.put('/requests/:id/resolve', requirePermission('settings.update'), async (req, res, next) => {
  try {
    const input = ResolveRequestSchema.parse(req.body);
    const dpr = await req.prismaTenant.dataPrincipalRequest.findFirst({
      where: { id: req.params.id },
    });
    if (!dpr) throw AppError.notFound('Data Principal request not found');

    if (!input.identityVerified) {
      throw AppError.badRequest(
        'Requester identity must be verified before fulfilling a Data Principal rights request.',
        'IDENTITY_VERIFICATION_REQUIRED'
      );
    }

    let nextStatus = 'COMPLETED';
    let retentionHoldReason: string | null = null;

    if (input.action === 'CORRECTION' && dpr.patientId && input.correctionFields) {
      await req.prismaTenant.patient.update({
        where: { id: dpr.patientId },
        data: {
          ...(input.correctionFields.email ? { email: input.correctionFields.email.trim().toLowerCase() } : {}),
          ...(input.correctionFields.address ? { address: sanitizeText(input.correctionFields.address) } : {}),
          ...(input.correctionFields.city ? { city: sanitizeText(input.correctionFields.city) } : {}),
        },
      });
    } else if (input.action === 'ERASURE' && dpr.patientId) {
      const policies = await req.prismaTenant.dataRetentionPolicy.findMany({
        where: { isActive: true },
      });
      const clinicalHold = policies.find(
        (p: any) =>
          (p.category === 'CLINICAL_RECORDS' || p.category === 'BILLING_ACCOUNTING') &&
          (p.legalHold || p.retentionDays >= 365)
      );
      const encounterCount = await req.prismaTenant.encounter.count({
        where: { patientId: dpr.patientId },
      });
      if (clinicalHold || encounterCount > 0) {
        nextStatus = 'REJECTED_RETENTION';
        retentionHoldReason =
          clinicalHold?.statutoryReference ||
          'Active clinical/statutory medical-record retention obligation prevents deletion of core clinical records (DPDP Act Section 12(3) & Section 8(7)).';
      } else {
        await req.prismaTenant.patient.update({
          where: { id: dpr.patientId },
          data: {
            email: null,
            aadhaarNumber: null,
            status: 'ANONYMIZED',
          },
        });
      }
    } else if (input.action === 'ESCALATE') {
      nextStatus = 'ESCALATED';
    }

    const updated = await req.prismaTenant.dataPrincipalRequest.update({
      where: { id: dpr.id },
      data: {
        identityVerified: true,
        status: nextStatus,
        retentionHoldReason,
        resolutionNotes: sanitizeText(input.resolutionNotes),
        resolvedAt: nextStatus === 'ESCALATED' ? null : new Date(),
        handledById: req.user?.userId || null,
      },
    });

    await req.prismaTenant.auditLog.create({
      data: {
        userId: req.user?.userId,
        action: `DATA_PRINCIPAL_REQUEST_${nextStatus}`,
        entity: 'DataPrincipalRequest',
        entityId: dpr.id,
        after: { requestType: dpr.requestType, status: nextStatus, retentionHoldReason },
      },
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 4. RETENTION POLICIES, DPA & HOSPITAL INCIDENTS
// ==========================================

router.get('/retention-policies', requirePermission('settings.update'), async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    let policies = await req.prismaTenant.dataRetentionPolicy.findMany({
      orderBy: { category: 'asc' },
    });
    if (policies.length === 0) {
      for (const p of DEFAULT_RETENTION_POLICIES) {
        await req.prismaTenant.dataRetentionPolicy.upsert({
          where: { tenantId_category: { tenantId, category: p.category } },
          update: {},
          create: { ...p, tenantId },
        });
      }
      policies = await req.prismaTenant.dataRetentionPolicy.findMany({
        orderBy: { category: 'asc' },
      });
    }
    res.json({ success: true, data: policies });
  } catch (err) {
    next(err);
  }
});

const UpdateRetentionSchema = z.object({
  category: z.string().min(1),
  purpose: z.string().min(3),
  retentionDays: z.coerce.number().int().min(1).max(36500),
  legalBasis: z.string().min(2),
  statutoryReference: z.string().optional(),
  autoAnonymize: z.boolean().default(false),
  legalHold: z.boolean().default(false),
});

router.put('/retention-policies', requirePermission('settings.update'), async (req, res, next) => {
  try {
    const input = UpdateRetentionSchema.parse(req.body);
    const tenantId = req.tenantId!;
    const policy = await req.prismaTenant.dataRetentionPolicy.upsert({
      where: { tenantId_category: { tenantId, category: input.category } },
      update: input,
      create: { ...input, tenantId },
    });
    await req.prismaTenant.auditLog.create({
      data: {
        userId: req.user?.userId,
        action: 'RETENTION_POLICY_UPDATED',
        entity: 'DataRetentionPolicy',
        entityId: policy.id,
        after: input,
      },
    });
    res.json({ success: true, data: policy });
  } catch (err) {
    next(err);
  }
});

router.get('/dpa', requirePermission('settings.update'), async (req, res, next) => {
  try {
    const dpa = await req.prismaTenant.dataProcessingAgreement.findFirst({
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: dpa });
  } catch (err) {
    next(err);
  }
});

router.get('/incidents', requirePermission('settings.update'), async (req, res, next) => {
  try {
    const { prisma } = await import('@enterprise-hms/database');
    const incidents = await (prisma as any).securityIncident.findMany({
      where: { tenantId: req.tenantId! },
      orderBy: { detectedAt: 'desc' },
    });
    res.json({ success: true, data: incidents });
  } catch (err) {
    next(err);
  }
});

export default router;
