-- CreateEnum
CREATE TYPE "LearningGoalStatus" AS ENUM ('OPEN', 'SUBMITTED', 'CHANGES_REQUESTED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "DesignTokenStatus" AS ENUM ('IN_REVIEW', 'APPROVED', 'REJECTED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "DesignTokenKind" AS ENUM ('COLOR', 'SPACING', 'RADIUS', 'FONT_FAMILY', 'FONT_SIZE');

-- CreateTable
CREATE TABLE "project_learning_goals" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "learnerId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "reviewerId" UUID,
    "title" VARCHAR(160) NOT NULL,
    "objective" TEXT NOT NULL,
    "evidence" TEXT,
    "feedback" TEXT,
    "dueAt" TIMESTAMP(3),
    "status" "LearningGoalStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_learning_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_design_tokens" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "name" VARCHAR(96) NOT NULL,
    "kind" "DesignTokenKind" NOT NULL,
    "value" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "version" INTEGER NOT NULL,
    "status" "DesignTokenStatus" NOT NULL DEFAULT 'IN_REVIEW',
    "createdById" UUID NOT NULL,
    "reviewerId" UUID,
    "feedback" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_design_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_github_events" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "hookId" VARCHAR(64) NOT NULL,
    "deliveryId" VARCHAR(64) NOT NULL,
    "payloadDigest" CHAR(64) NOT NULL,
    "repositoryId" VARCHAR(32) NOT NULL,
    "repositoryName" VARCHAR(201) NOT NULL,
    "eventKind" VARCHAR(32) NOT NULL,
    "externalId" VARCHAR(32) NOT NULL,
    "label" VARCHAR(200) NOT NULL,
    "status" VARCHAR(60) NOT NULL,
    "providerAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_github_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "project_learning_goals_companyId_projectId_learnerId_status_idx" ON "project_learning_goals"("companyId", "projectId", "learnerId", "status");

-- CreateIndex
CREATE INDEX "project_learning_goals_companyId_projectId_updatedAt_idx" ON "project_learning_goals"("companyId", "projectId", "updatedAt");

-- CreateIndex
CREATE INDEX "project_design_tokens_companyId_projectId_status_name_idx" ON "project_design_tokens"("companyId", "projectId", "status", "name");

-- CreateIndex
CREATE UNIQUE INDEX "project_design_tokens_companyId_projectId_name_version_key" ON "project_design_tokens"("companyId", "projectId", "name", "version");

-- CreateIndex
CREATE INDEX "project_github_events_companyId_projectId_providerAt_idx" ON "project_github_events"("companyId", "projectId", "providerAt");

-- CreateIndex
CREATE UNIQUE INDEX "project_github_events_hookId_deliveryId_key" ON "project_github_events"("hookId", "deliveryId");

-- CreateIndex
CREATE UNIQUE INDEX "project_github_events_hookId_payloadDigest_key" ON "project_github_events"("hookId", "payloadDigest");

-- AddForeignKey
ALTER TABLE "project_learning_goals" ADD CONSTRAINT "project_learning_goals_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_learning_goals" ADD CONSTRAINT "project_learning_goals_companyId_projectId_fkey" FOREIGN KEY ("companyId", "projectId") REFERENCES "projects"("companyId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_learning_goals" ADD CONSTRAINT "project_learning_goals_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_learning_goals" ADD CONSTRAINT "project_learning_goals_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_learning_goals" ADD CONSTRAINT "project_learning_goals_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_design_tokens" ADD CONSTRAINT "project_design_tokens_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_design_tokens" ADD CONSTRAINT "project_design_tokens_companyId_projectId_fkey" FOREIGN KEY ("companyId", "projectId") REFERENCES "projects"("companyId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_design_tokens" ADD CONSTRAINT "project_design_tokens_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_design_tokens" ADD CONSTRAINT "project_design_tokens_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_github_events" ADD CONSTRAINT "project_github_events_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_github_events" ADD CONSTRAINT "project_github_events_companyId_projectId_fkey" FOREIGN KEY ("companyId", "projectId") REFERENCES "projects"("companyId", "id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Independent decisions and one current approved token per name.
ALTER TABLE "project_learning_goals" ADD CONSTRAINT "learning_independent_reviewer" CHECK ("reviewerId" IS NULL OR "reviewerId" <> "learnerId");
ALTER TABLE "project_design_tokens" ADD CONSTRAINT "design_token_independent_reviewer" CHECK ("reviewerId" IS NULL OR "reviewerId" <> "createdById");
ALTER TABLE "project_design_tokens" ADD CONSTRAINT "design_token_positive_version" CHECK ("version" > 0);
CREATE UNIQUE INDEX "design_token_current_approved" ON "project_design_tokens"("companyId","projectId","name") WHERE "status" = 'APPROVED';
CREATE UNIQUE INDEX "design_token_pending" ON "project_design_tokens"("companyId","projectId","name") WHERE "status" = 'IN_REVIEW';
