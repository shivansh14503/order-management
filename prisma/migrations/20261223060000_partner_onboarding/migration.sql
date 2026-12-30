-- CreateEnum
CREATE TYPE "OnboardingStatus" AS ENUM ('INVITED', 'FILLING', 'SENT', 'FIX_ASKED', 'APPROVED', 'DECLINED');

-- CreateEnum
CREATE TYPE "PartnerOrigin" AS ENUM ('TEAM', 'INVITED', 'SIGNED_UP');

-- CreateEnum
CREATE TYPE "BusinessType" AS ENUM ('PROPRIETORSHIP', 'PARTNERSHIP', 'LLP', 'PRIVATE_LIMITED', 'OTHER');

-- CreateEnum
CREATE TYPE "CheckResult" AS ENUM ('GOOD', 'FIX');

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "businessType" "BusinessType",
ADD COLUMN     "fssaiNumber" TEXT,
ADD COLUMN     "fssaiValidUntil" TIMESTAMP(3),
ADD COLUMN     "hasFssai" BOOLEAN,
ADD COLUMN     "hasGstin" BOOLEAN,
ADD COLUMN     "onboarding" "OnboardingStatus" NOT NULL DEFAULT 'APPROVED',
ADD COLUMN     "origin" "PartnerOrigin" NOT NULL DEFAULT 'TEAM',
ADD COLUMN     "pan" TEXT,
ADD COLUMN     "portalOpen" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "sentAt" TIMESTAMP(3),
ADD COLUMN     "setupDraft" JSONB,
ADD COLUMN     "setupStep" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailConfirmed" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "PartnerSignUp" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "codeSentAt" TIMESTAMP(3) NOT NULL,
    "codeExpires" TIMESTAMP(3) NOT NULL,
    "tries" INTEGER NOT NULL DEFAULT 0,
    "sends" INTEGER NOT NULL DEFAULT 1,
    "sendsSince" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipHash" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PartnerSignUp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerDocument" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OnboardingCheck" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "result" "CheckResult",
    "note" TEXT,
    "fixedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OnboardingCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OnboardingEvent" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OnboardingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PartnerSignUp_email_key" ON "PartnerSignUp"("email");

-- CreateIndex
CREATE INDEX "PartnerSignUp_ipHash_createdAt_idx" ON "PartnerSignUp"("ipHash", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerDocument_fileKey_key" ON "CustomerDocument"("fileKey");

-- CreateIndex
CREATE INDEX "CustomerDocument_customerId_kind_idx" ON "CustomerDocument"("customerId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "OnboardingCheck_customerId_item_key" ON "OnboardingCheck"("customerId", "item");

-- CreateIndex
CREATE INDEX "OnboardingEvent_customerId_createdAt_idx" ON "OnboardingEvent"("customerId", "createdAt");

-- CreateIndex
CREATE INDEX "Customer_onboarding_idx" ON "Customer"("onboarding");

-- AddForeignKey
ALTER TABLE "CustomerDocument" ADD CONSTRAINT "CustomerDocument_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnboardingCheck" ADD CONSTRAINT "OnboardingCheck_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnboardingEvent" ADD CONSTRAINT "OnboardingEvent_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Keep Supabase's public REST API locked out of the new tables, like every other table.
ALTER TABLE "PartnerSignUp" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerDocument" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OnboardingCheck" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OnboardingEvent" ENABLE ROW LEVEL SECURITY;
