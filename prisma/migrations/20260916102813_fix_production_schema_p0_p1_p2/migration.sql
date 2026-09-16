/*
  Warnings:

  - You are about to drop the column `address` on the `companies` table. All the data in the column will be lost.
  - You are about to drop the column `city` on the `companies` table. All the data in the column will be lost.
  - You are about to drop the column `country` on the `companies` table. All the data in the column will be lost.
  - You are about to drop the column `pincode` on the `companies` table. All the data in the column will be lost.
  - You are about to drop the column `state` on the `companies` table. All the data in the column will be lost.
  - You are about to drop the column `trialEndsAt` on the `companies` table. All the data in the column will be lost.
  - You are about to drop the column `valueType` on the `features` table. All the data in the column will be lost.
  - You are about to drop the column `reportsToId` on the `invitations` table. All the data in the column will be lost.
  - You are about to drop the column `isActive` on the `plans` table. All the data in the column will be lost.
  - You are about to drop the column `monthlyPrice` on the `plans` table. All the data in the column will be lost.
  - You are about to drop the column `yearlyPrice` on the `plans` table. All the data in the column will be lost.
  - You are about to drop the column `reviewerId` on the `qa_signoffs` table. All the data in the column will be lost.
  - You are about to drop the column `testRunId` on the `qa_signoffs` table. All the data in the column will be lost.
  - You are about to drop the column `amount` on the `quotations` table. All the data in the column will be lost.
  - You are about to drop the column `projectId` on the `quotations` table. All the data in the column will be lost.
  - You are about to drop the column `startedAt` on the `subscriptions` table. All the data in the column will be lost.
  - You are about to drop the column `trialEndAt` on the `subscriptions` table. All the data in the column will be lost.
  - You are about to drop the column `trialStartAt` on the `subscriptions` table. All the data in the column will be lost.
  - You are about to drop the column `reviewerId` on the `tasks` table. All the data in the column will be lost.
  - You are about to drop the column `reportsToId` on the `users` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[documentId,sectionKey]` on the table `document_sections` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[code]` on the table `plans` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `projectId` to the `document_sections` table without a default value. This is not possible if the table is not empty.
  - Added the required column `sectionKey` to the `document_sections` table without a default value. This is not possible if the table is not empty.
  - Added the required column `type` to the `features` table without a default value. This is not possible if the table is not empty.
  - Added the required column `code` to the `plans` table without a default value. This is not possible if the table is not empty.
  - Added the required column `priceMonthly` to the `plans` table without a default value. This is not possible if the table is not empty.
  - Added the required column `priceYearly` to the `plans` table without a default value. This is not possible if the table is not empty.
  - Added the required column `clientId` to the `quotations` table without a default value. This is not possible if the table is not empty.
  - Added the required column `subtotal` to the `quotations` table without a default value. This is not possible if the table is not empty.
  - Added the required column `total` to the `quotations` table without a default value. This is not possible if the table is not empty.
  - Added the required column `documentVersionId` to the `section_reviews` table without a default value. This is not possible if the table is not empty.
  - Made the column `currentPeriodStart` on table `subscriptions` required. This step will fail if there are existing NULL values in that column.
  - Made the column `currentPeriodEnd` on table `subscriptions` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "platform_audit_logs" DROP CONSTRAINT "platform_audit_logs_adminId_fkey";

-- DropForeignKey
ALTER TABLE "qa_signoffs" DROP CONSTRAINT "qa_signoffs_reviewerId_fkey";

-- DropForeignKey
ALTER TABLE "qa_signoffs" DROP CONSTRAINT "qa_signoffs_testRunId_fkey";

-- DropForeignKey
ALTER TABLE "quotations" DROP CONSTRAINT "quotations_projectId_fkey";

-- DropForeignKey
ALTER TABLE "tasks" DROP CONSTRAINT "tasks_reviewerId_fkey";

-- DropForeignKey
ALTER TABLE "users" DROP CONSTRAINT "users_reportsToId_fkey";

-- DropIndex
DROP INDEX "plans_slug_key";

-- DropIndex
DROP INDEX "qa_signoffs_testRunId_idx";

-- DropIndex
DROP INDEX "quotations_projectId_key";

-- DropIndex
DROP INDEX "tasks_reviewerId_idx";

-- DropIndex
DROP INDEX "users_companyId_reportsToId_idx";

-- DropIndex
DROP INDEX "users_reportsToId_idx";

-- AlterTable
ALTER TABLE "companies" DROP COLUMN "address",
DROP COLUMN "city",
DROP COLUMN "country",
DROP COLUMN "pincode",
DROP COLUMN "state",
DROP COLUMN "trialEndsAt",
ADD COLUMN     "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "phone" DROP NOT NULL;

-- AlterTable
ALTER TABLE "document_sections" ADD COLUMN     "projectId" UUID NOT NULL,
ADD COLUMN     "sectionKey" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "features" DROP COLUMN "valueType",
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "type" "FeatureType" NOT NULL;

-- AlterTable
ALTER TABLE "invitations" DROP COLUMN "reportsToId",
ADD COLUMN     "managerId" UUID;

-- AlterTable
ALTER TABLE "plans" DROP COLUMN "isActive",
DROP COLUMN "monthlyPrice",
DROP COLUMN "yearlyPrice",
ADD COLUMN     "code" TEXT NOT NULL,
ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'INR',
ADD COLUMN     "priceMonthly" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "priceYearly" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "status" "PlanStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "trialDays" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "slug" DROP NOT NULL;

-- AlterTable
ALTER TABLE "qa_signoffs" DROP COLUMN "reviewerId",
DROP COLUMN "testRunId",
ADD COLUMN     "reviewedById" UUID;

-- AlterTable
ALTER TABLE "quotations" DROP COLUMN "amount",
DROP COLUMN "projectId",
ADD COLUMN     "clientId" UUID NOT NULL,
ADD COLUMN     "subtotal" DECIMAL(14,2) NOT NULL,
ADD COLUMN     "tax" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "total" DECIMAL(14,2) NOT NULL;

-- AlterTable
ALTER TABLE "section_reviews" ADD COLUMN     "documentVersionId" UUID NOT NULL,
ADD COLUMN     "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE "subscriptions" DROP COLUMN "startedAt",
DROP COLUMN "trialEndAt",
DROP COLUMN "trialStartAt",
ADD COLUMN     "trialEnd" TIMESTAMP(3),
ADD COLUMN     "trialStart" TIMESTAMP(3),
ALTER COLUMN "currentPeriodStart" SET NOT NULL,
ALTER COLUMN "currentPeriodEnd" SET NOT NULL;

-- AlterTable
ALTER TABLE "tasks" DROP COLUMN "reviewerId",
ADD COLUMN     "actualMinutes" INTEGER,
ADD COLUMN     "estimatedMinutes" INTEGER,
ADD COLUMN     "parentTaskId" UUID;

-- AlterTable
ALTER TABLE "users" DROP COLUMN "reportsToId",
ADD COLUMN     "avatarUrl" TEXT,
ADD COLUMN     "managerId" UUID;

-- CreateTable
CREATE TABLE "quotation_items" (
    "id" UUID NOT NULL,
    "quotationId" UUID NOT NULL,
    "lineNumber" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quotation_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_admins" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "PlatformAdminRole" NOT NULL DEFAULT 'SUPPORT_ADMIN',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_admin_sessions" (
    "id" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_admin_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "quotation_items_quotationId_idx" ON "quotation_items"("quotationId");

-- CreateIndex
CREATE UNIQUE INDEX "platform_admins_email_key" ON "platform_admins"("email");

-- CreateIndex
CREATE INDEX "platform_admins_email_idx" ON "platform_admins"("email");

-- CreateIndex
CREATE INDEX "platform_admins_role_idx" ON "platform_admins"("role");

-- CreateIndex
CREATE UNIQUE INDEX "platform_admin_sessions_refreshTokenHash_key" ON "platform_admin_sessions"("refreshTokenHash");

-- CreateIndex
CREATE INDEX "platform_admin_sessions_adminId_idx" ON "platform_admin_sessions"("adminId");

-- CreateIndex
CREATE INDEX "platform_admin_sessions_expiresAt_idx" ON "platform_admin_sessions"("expiresAt");

-- CreateIndex
CREATE INDEX "platform_admin_sessions_revokedAt_idx" ON "platform_admin_sessions"("revokedAt");

-- CreateIndex
CREATE INDEX "document_sections_projectId_idx" ON "document_sections"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "document_sections_documentId_sectionKey_key" ON "document_sections"("documentId", "sectionKey");

-- CreateIndex
CREATE UNIQUE INDEX "plans_code_key" ON "plans"("code");

-- CreateIndex
CREATE INDEX "plans_status_idx" ON "plans"("status");

-- CreateIndex
CREATE INDEX "qa_signoffs_reviewedById_idx" ON "qa_signoffs"("reviewedById");

-- CreateIndex
CREATE INDEX "quotations_clientId_idx" ON "quotations"("clientId");

-- CreateIndex
CREATE INDEX "section_reviews_documentVersionId_idx" ON "section_reviews"("documentVersionId");

-- CreateIndex
CREATE INDEX "section_reviews_status_idx" ON "section_reviews"("status");

-- CreateIndex
CREATE INDEX "tasks_parentTaskId_idx" ON "tasks"("parentTaskId");

-- CreateIndex
CREATE INDEX "users_companyId_managerId_idx" ON "users"("companyId", "managerId");

-- CreateIndex
CREATE INDEX "users_managerId_idx" ON "users"("managerId");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_sections" ADD CONSTRAINT "document_sections_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "section_reviews" ADD CONSTRAINT "section_reviews_documentVersionId_fkey" FOREIGN KEY ("documentVersionId") REFERENCES "document_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_parentTaskId_fkey" FOREIGN KEY ("parentTaskId") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qa_signoffs" ADD CONSTRAINT "qa_signoffs_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_admin_sessions" ADD CONSTRAINT "platform_admin_sessions_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "platform_admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_audit_logs" ADD CONSTRAINT "platform_audit_logs_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "platform_admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;
