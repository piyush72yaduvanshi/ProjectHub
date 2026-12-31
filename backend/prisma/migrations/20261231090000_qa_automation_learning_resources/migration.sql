-- CreateEnum
CREATE TYPE "QaEnvironmentKind" AS ENUM ('DEVELOPMENT', 'QA', 'STAGING', 'PRODUCTION');

-- CreateEnum
CREATE TYPE "AutomationResult" AS ENUM ('PASSED', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "LearningResourceKind" AS ENUM ('GUIDE', 'EXERCISE', 'COURSE');

-- AlterTable
ALTER TABLE "project_learning_goals" ADD COLUMN     "resourceId" UUID;

-- CreateTable
CREATE TABLE "project_qa_environments" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "kind" "QaEnvironmentKind" NOT NULL,
    "description" VARCHAR(500),
    "retired" BOOLEAN NOT NULL DEFAULT false,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_qa_environments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_automation_reports" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "environmentId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "payloadDigest" CHAR(64) NOT NULL,
    "suite" VARCHAR(120) NOT NULL,
    "commitSha" CHAR(40) NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3) NOT NULL,
    "passed" INTEGER NOT NULL,
    "failed" INTEGER NOT NULL,
    "skipped" INTEGER NOT NULL,
    "coveredLines" INTEGER,
    "totalLines" INTEGER,
    "result" "AutomationResult" NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_automation_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_learning_resources" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "kind" "LearningResourceKind" NOT NULL,
    "content" TEXT NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_learning_resources_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "project_qa_environments_companyId_projectId_id_key" ON "project_qa_environments"("companyId", "projectId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "project_qa_environments_companyId_projectId_name_key" ON "project_qa_environments"("companyId", "projectId", "name");

-- CreateIndex
CREATE INDEX "project_automation_reports_companyId_projectId_finishedAt_i_idx" ON "project_automation_reports"("companyId", "projectId", "finishedAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "project_automation_reports_companyId_projectId_requestId_key" ON "project_automation_reports"("companyId", "projectId", "requestId");

-- CreateIndex
CREATE INDEX "project_learning_resources_companyId_projectId_archived_cre_idx" ON "project_learning_resources"("companyId", "projectId", "archived", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "project_learning_resources_companyId_projectId_id_key" ON "project_learning_resources"("companyId", "projectId", "id");

-- AddForeignKey
ALTER TABLE "project_learning_goals" ADD CONSTRAINT "project_learning_goals_companyId_projectId_resourceId_fkey" FOREIGN KEY ("companyId", "projectId", "resourceId") REFERENCES "project_learning_resources"("companyId", "projectId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_qa_environments" ADD CONSTRAINT "project_qa_environments_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_qa_environments" ADD CONSTRAINT "project_qa_environments_companyId_projectId_fkey" FOREIGN KEY ("companyId", "projectId") REFERENCES "projects"("companyId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_automation_reports" ADD CONSTRAINT "project_automation_reports_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_automation_reports" ADD CONSTRAINT "project_automation_reports_companyId_projectId_fkey" FOREIGN KEY ("companyId", "projectId") REFERENCES "projects"("companyId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_automation_reports" ADD CONSTRAINT "project_automation_reports_companyId_projectId_environment_fkey" FOREIGN KEY ("companyId", "projectId", "environmentId") REFERENCES "project_qa_environments"("companyId", "projectId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_learning_resources" ADD CONSTRAINT "project_learning_resources_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_learning_resources" ADD CONSTRAINT "project_learning_resources_companyId_projectId_fkey" FOREIGN KEY ("companyId", "projectId") REFERENCES "projects"("companyId", "id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Preserve invariants even for non-HTTP database writers.
ALTER TABLE "project_automation_reports" ADD CONSTRAINT "automation_test_counts_ck" CHECK (
  "passed" BETWEEN 0 AND 10000000 AND "failed" BETWEEN 0 AND 10000000 AND "skipped" BETWEEN 0 AND 10000000 AND "passed"+"failed"+"skipped">0
);
ALTER TABLE "project_automation_reports" ADD CONSTRAINT "automation_coverage_ck" CHECK (
  ("coveredLines" IS NULL AND "totalLines" IS NULL) OR
  ("coveredLines" IS NOT NULL AND "totalLines" IS NOT NULL AND "totalLines" BETWEEN 1 AND 10000000 AND "coveredLines" BETWEEN 0 AND "totalLines")
);
ALTER TABLE "project_automation_reports" ADD CONSTRAINT "automation_result_ck" CHECK (
  ("failed">0 AND "result"='FAILED') OR ("failed"=0 AND "passed">0 AND "result"='PASSED') OR ("failed"=0 AND "passed"=0 AND "result"='SKIPPED')
);
ALTER TABLE "project_automation_reports" ADD CONSTRAINT "automation_time_ck" CHECK ("finishedAt">="startedAt" AND "finishedAt"-"startedAt"<=interval '24 hours');
ALTER TABLE "project_automation_reports" ADD CONSTRAINT "automation_sha_ck" CHECK ("commitSha" ~ '^[0-9a-f]{40}$' AND "payloadDigest" ~ '^[0-9a-f]{64}$');
