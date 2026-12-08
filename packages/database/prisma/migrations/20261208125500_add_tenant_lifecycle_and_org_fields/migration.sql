-- AlterTable
ALTER TABLE "tenants"
ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN "organizationType" TEXT NOT NULL DEFAULT 'HOSPITAL',
ADD COLUMN "contactPerson" TEXT,
ADD COLUMN "contactEmail" TEXT,
ADD COLUMN "contactPhone" TEXT,
ADD COLUMN "brandColor" TEXT,
ADD COLUMN "suspendedAt" TIMESTAMP(3),
ADD COLUMN "suspendedReason" TEXT;
