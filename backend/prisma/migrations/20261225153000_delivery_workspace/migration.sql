-- CreateEnum
CREATE TYPE "DeliveryReleaseStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED', 'RELEASED');

-- CreateEnum
CREATE TYPE "DeliveryReviewKind" AS ENUM ('CODE', 'DESIGN');

-- CreateEnum
CREATE TYPE "DeliveryReviewStatus" AS ENUM ('PENDING', 'CHANGES_REQUESTED', 'APPROVED');

-- AlterTable
ALTER TABLE "qa_signoffs" ADD COLUMN     "testRunId" UUID;

-- CreateTable
CREATE TABLE "delivery_epics" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "goal" VARCHAR(2000),
    "dueDate" TIMESTAMP(3),
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_epics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_epic_tasks" (
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "epicId" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_epic_tasks_pkey" PRIMARY KEY ("companyId","projectId","taskId")
);

-- CreateTable
CREATE TABLE "delivery_dependencies" (
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "dependentId" UUID NOT NULL,
    "prerequisiteId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_dependencies_pkey" PRIMARY KEY ("companyId","projectId","dependentId","prerequisiteId")
);

-- CreateTable
CREATE TABLE "delivery_reviews" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "kind" "DeliveryReviewKind" NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "pullRequestUrl" VARCHAR(400),
    "designVersionId" UUID,
    "status" "DeliveryReviewStatus" NOT NULL DEFAULT 'PENDING',
    "submittedById" UUID NOT NULL,
    "reviewedById" UUID,
    "reviewNote" VARCHAR(2000),
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_releases" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "version" VARCHAR(80) NOT NULL,
    "summary" VARCHAR(2000),
    "targetDate" TIMESTAMP(3),
    "status" "DeliveryReleaseStatus" NOT NULL DEFAULT 'DRAFT',
    "qaRunId" UUID,
    "createdById" UUID NOT NULL,
    "approvedById" UUID,
    "approvedAt" TIMESTAMP(3),
    "releasedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_releases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_release_tasks" (
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "releaseId" UUID NOT NULL,
    "taskId" UUID NOT NULL,

    CONSTRAINT "delivery_release_tasks_pkey" PRIMARY KEY ("companyId","projectId","releaseId","taskId")
);

-- CreateIndex
CREATE INDEX "delivery_epics_companyId_projectId_createdAt_id_idx" ON "delivery_epics"("companyId", "projectId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_epics_identity_key" ON "delivery_epics"("companyId", "projectId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_epics_companyId_projectId_name_key" ON "delivery_epics"("companyId", "projectId", "name");

-- CreateIndex
CREATE INDEX "delivery_epic_tasks_companyId_projectId_epicId_idx" ON "delivery_epic_tasks"("companyId", "projectId", "epicId");

-- CreateIndex
CREATE INDEX "delivery_dependencies_companyId_projectId_prerequisiteId_idx" ON "delivery_dependencies"("companyId", "projectId", "prerequisiteId");

-- CreateIndex
CREATE INDEX "delivery_reviews_companyId_projectId_createdAt_id_idx" ON "delivery_reviews"("companyId", "projectId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "delivery_reviews_companyId_projectId_taskId_status_idx" ON "delivery_reviews"("companyId", "projectId", "taskId", "status");

-- CreateIndex
CREATE INDEX "delivery_releases_companyId_projectId_createdAt_id_idx" ON "delivery_releases"("companyId", "projectId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_releases_identity_key" ON "delivery_releases"("companyId", "projectId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_releases_companyId_projectId_version_key" ON "delivery_releases"("companyId", "projectId", "version");

-- CreateIndex
CREATE INDEX "delivery_release_tasks_companyId_projectId_taskId_idx" ON "delivery_release_tasks"("companyId", "projectId", "taskId");

-- CreateIndex
CREATE UNIQUE INDEX "projects_tenant_identity_key" ON "projects"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "design_versions_tenant_identity_key" ON "design_versions"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "tasks_tenant_project_identity_key" ON "tasks"("companyId", "projectId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "test_runs_tenant_project_identity_key" ON "test_runs"("companyId", "projectId", "id");

-- CreateIndex
CREATE INDEX "qa_signoffs_companyId_projectId_testRunId_idx" ON "qa_signoffs"("companyId", "projectId", "testRunId");

-- AddForeignKey
ALTER TABLE "qa_signoffs" ADD CONSTRAINT "qa_signoffs_companyId_projectId_testRunId_fkey" FOREIGN KEY ("companyId", "projectId", "testRunId") REFERENCES "test_runs"("companyId", "projectId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_epics" ADD CONSTRAINT "delivery_epics_companyId_projectId_fkey" FOREIGN KEY ("companyId", "projectId") REFERENCES "projects"("companyId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_epic_tasks" ADD CONSTRAINT "delivery_epic_tasks_companyId_projectId_epicId_fkey" FOREIGN KEY ("companyId", "projectId", "epicId") REFERENCES "delivery_epics"("companyId", "projectId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_epic_tasks" ADD CONSTRAINT "delivery_epic_tasks_companyId_projectId_taskId_fkey" FOREIGN KEY ("companyId", "projectId", "taskId") REFERENCES "tasks"("companyId", "projectId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_dependencies" ADD CONSTRAINT "delivery_dependencies_companyId_projectId_dependentId_fkey" FOREIGN KEY ("companyId", "projectId", "dependentId") REFERENCES "tasks"("companyId", "projectId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_dependencies" ADD CONSTRAINT "delivery_dependencies_companyId_projectId_prerequisiteId_fkey" FOREIGN KEY ("companyId", "projectId", "prerequisiteId") REFERENCES "tasks"("companyId", "projectId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_reviews" ADD CONSTRAINT "delivery_reviews_companyId_projectId_taskId_fkey" FOREIGN KEY ("companyId", "projectId", "taskId") REFERENCES "tasks"("companyId", "projectId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_reviews" ADD CONSTRAINT "delivery_reviews_companyId_designVersionId_fkey" FOREIGN KEY ("companyId", "designVersionId") REFERENCES "design_versions"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_releases" ADD CONSTRAINT "delivery_releases_companyId_projectId_fkey" FOREIGN KEY ("companyId", "projectId") REFERENCES "projects"("companyId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_releases" ADD CONSTRAINT "delivery_releases_companyId_projectId_qaRunId_fkey" FOREIGN KEY ("companyId", "projectId", "qaRunId") REFERENCES "test_runs"("companyId", "projectId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_release_tasks" ADD CONSTRAINT "delivery_release_tasks_companyId_projectId_releaseId_fkey" FOREIGN KEY ("companyId", "projectId", "releaseId") REFERENCES "delivery_releases"("companyId", "projectId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_release_tasks" ADD CONSTRAINT "delivery_release_tasks_companyId_projectId_taskId_fkey" FOREIGN KEY ("companyId", "projectId", "taskId") REFERENCES "tasks"("companyId", "projectId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "delivery_dependencies" ADD CONSTRAINT "delivery_dependencies_not_self" CHECK ("dependentId" <> "prerequisiteId");
