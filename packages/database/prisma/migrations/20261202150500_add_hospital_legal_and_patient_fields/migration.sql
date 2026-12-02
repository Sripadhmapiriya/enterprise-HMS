-- AlterTable
ALTER TABLE "hospitals"
ADD COLUMN "legalEntityName" TEXT,
ADD COLUMN "registrationNumber" TEXT,
ADD COLUMN "gstin" TEXT,
ADD COLUMN "gstNotApplicable" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "gstNotApplicableReason" TEXT,
ADD COLUMN "pan" TEXT,
ADD COLUMN "drugLicenseNumber" TEXT,
ADD COLUMN "labRegistrationNumber" TEXT,
ADD COLUMN "nabhAccreditation" TEXT,
ADD COLUMN "establishedYear" INTEGER,
ADD COLUMN "area" TEXT,
ADD COLUMN "district" TEXT,
ADD COLUMN "authorizedPersonName" TEXT,
ADD COLUMN "authorizedPersonDesignation" TEXT,
ADD COLUMN "authorizedPersonMobile" TEXT,
ADD COLUMN "authorizedPersonEmail" TEXT,
ADD COLUMN "bankAccountHolder" TEXT,
ADD COLUMN "bankAccountNumber" TEXT,
ADD COLUMN "bankIfsc" TEXT,
ADD COLUMN "registrationDocKey" TEXT,
ADD COLUMN "gstDocKey" TEXT,
ADD COLUMN "verificationStatus" TEXT NOT NULL DEFAULT 'PENDING',
ADD COLUMN "verificationNote" TEXT,
ADD COLUMN "verifiedAt" TIMESTAMP(3),
ADD COLUMN "verifiedById" TEXT;

-- AlterTable
ALTER TABLE "patients"
ADD COLUMN "isApproximateDob" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "aadhaarNumber" TEXT,
ADD COLUMN "insuranceProvider" TEXT,
ADD COLUMN "insurancePolicyNumber" TEXT,
ADD COLUMN "guardianName" TEXT,
ADD COLUMN "guardianRelation" TEXT,
ADD COLUMN "guardianMobile" TEXT;
