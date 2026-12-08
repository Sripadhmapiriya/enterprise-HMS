-- AlterTable
ALTER TABLE "patient_consents"
ADD COLUMN "noticeVersion" TEXT,
ADD COLUMN "purposeCode" TEXT,
ADD COLUMN "legalBasis" TEXT NOT NULL DEFAULT 'CONSENT',
ADD COLUMN "collectionMethod" TEXT,
ADD COLUMN "withdrawnAt" TIMESTAMP(3),
ADD COLUMN "withdrawalReason" TEXT,
ADD COLUMN "guardianVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "guardianName" TEXT,
ADD COLUMN "guardianRelation" TEXT;

CREATE INDEX "patient_consents_tenantId_purposeCode_status_idx" ON "patient_consents"("tenantId", "purposeCode", "status");

-- CreateTable
CREATE TABLE "privacy_notices" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT,
    "version" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "dataCategories" JSONB NOT NULL,
    "purposes" JSONB NOT NULL,
    "sharingRecipients" JSONB NOT NULL,
    "privacyOfficerName" TEXT NOT NULL,
    "privacyOfficerEmail" TEXT NOT NULL,
    "grievanceOfficerName" TEXT NOT NULL,
    "grievanceOfficerEmail" TEXT NOT NULL,
    "grievanceOfficerPhone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "privacy_notices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "privacy_notices_tenantId_version_key" ON "privacy_notices"("tenantId", "version");
CREATE INDEX "privacy_notices_tenantId_isActive_idx" ON "privacy_notices"("tenantId", "isActive");

-- CreateTable
CREATE TABLE "data_processing_purposes" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "legalBasis" TEXT NOT NULL DEFAULT 'CONSENT',
    "isMandatoryForCare" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_processing_purposes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "data_processing_purposes_tenantId_code_key" ON "data_processing_purposes"("tenantId", "code");
CREATE INDEX "data_processing_purposes_tenantId_idx" ON "data_processing_purposes"("tenantId");

-- CreateTable
CREATE TABLE "data_principal_requests" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT,
    "patientId" TEXT,
    "requestNumber" TEXT NOT NULL,
    "requestType" TEXT NOT NULL,
    "requesterName" TEXT NOT NULL,
    "requesterContact" TEXT,
    "requesterRelation" TEXT NOT NULL DEFAULT 'SELF',
    "identityVerified" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "retentionHoldReason" TEXT,
    "resolutionNotes" TEXT,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "handledById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_principal_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "data_principal_requests_requestNumber_key" ON "data_principal_requests"("requestNumber");
CREATE INDEX "data_principal_requests_tenantId_status_idx" ON "data_principal_requests"("tenantId", "status");
CREATE INDEX "data_principal_requests_tenantId_patientId_idx" ON "data_principal_requests"("tenantId", "patientId");

-- CreateTable
CREATE TABLE "data_retention_policies" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "retentionDays" INTEGER NOT NULL,
    "legalBasis" TEXT NOT NULL,
    "statutoryReference" TEXT,
    "autoAnonymize" BOOLEAN NOT NULL DEFAULT false,
    "legalHold" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_retention_policies_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "data_retention_policies_tenantId_category_key" ON "data_retention_policies"("tenantId", "category");
CREATE INDEX "data_retention_policies_tenantId_idx" ON "data_retention_policies"("tenantId");

-- CreateTable
CREATE TABLE "security_incidents" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "incidentNumber" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'HIGH',
    "status" TEXT NOT NULL DEFAULT 'DETECTED',
    "affectedIndividualsCount" INTEGER NOT NULL DEFAULT 0,
    "affectedDataCategories" JSONB NOT NULL,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dpbNotificationDueAt" TIMESTAMP(3) NOT NULL,
    "dpbNotifiedAt" TIMESTAMP(3),
    "principalsNotifiedAt" TIMESTAMP(3),
    "hospitalNotifiedAt" TIMESTAMP(3),
    "containmentActions" TEXT,
    "remediationNotes" TEXT,
    "reportedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "security_incidents_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "security_incidents_incidentNumber_key" ON "security_incidents"("incidentNumber");
CREATE INDEX "security_incidents_tenantId_status_idx" ON "security_incidents"("tenantId", "status");

-- CreateTable
CREATE TABLE "data_processing_agreements" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "dpaVersion" TEXT NOT NULL DEFAULT '1.0',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "signedByHospitalName" TEXT,
    "signedByAtriowingsName" TEXT,
    "signedAt" TIMESTAMP(3),
    "permittedPurposes" TEXT NOT NULL,
    "subprocessorsApproved" BOOLEAN NOT NULL DEFAULT true,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_processing_agreements_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "data_processing_agreements_tenantId_status_idx" ON "data_processing_agreements"("tenantId", "status");

-- CreateTable
CREATE TABLE "subprocessors" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "dataShared" TEXT NOT NULL,
    "processingLocation" TEXT NOT NULL,
    "dpaStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    "retentionPractice" TEXT NOT NULL,
    "transferSafeguards" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subprocessors_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "subprocessors_name_key" ON "subprocessors"("name");
