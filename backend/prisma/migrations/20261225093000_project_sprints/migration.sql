-- Additive migration; existing task records remain intact.
CREATE TYPE "SprintStatus" AS ENUM ('PLANNED', 'ACTIVE', 'COMPLETED');
CREATE TABLE "project_sprints" (
  "id" UUID NOT NULL,
  "companyId" UUID NOT NULL,
  "projectId" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "goal" TEXT,
  "status" "SprintStatus" NOT NULL DEFAULT 'PLANNED',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "project_sprints_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "project_sprints_dates_check" CHECK ("endsAt" > "startsAt")
);
CREATE INDEX "project_sprints_companyId_projectId_status_idx" ON "project_sprints"("companyId", "projectId", "status");
CREATE UNIQUE INDEX "project_sprints_one_active_per_project" ON "project_sprints"("projectId") WHERE "status" = 'ACTIVE';
ALTER TABLE "project_sprints" ADD CONSTRAINT "project_sprints_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "project_sprints" ADD CONSTRAINT "project_sprints_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tasks" ADD COLUMN "sprintId" UUID, ADD COLUMN "storyPoints" INTEGER;
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_storyPoints_check" CHECK ("storyPoints" IS NULL OR ("storyPoints" >= 0 AND "storyPoints" <= 100));
CREATE INDEX "tasks_companyId_projectId_sprintId_idx" ON "tasks"("companyId", "projectId", "sprintId");
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_sprintId_fkey" FOREIGN KEY ("sprintId") REFERENCES "project_sprints"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Bounded retrieval/board queries; assess online build strategy for large existing production tables.
CREATE INDEX "projects_companyId_id_idx" ON "projects"("companyId","id");
CREATE INDEX "tasks_companyId_projectId_updatedAt_id_idx" ON "tasks"("companyId","projectId","updatedAt","id");
CREATE INDEX "tasks_tenant_project_assignee_updated_idx" ON "tasks"("companyId","projectId","assignedToId","updatedAt","id");
CREATE INDEX "defects_companyId_projectId_updatedAt_id_idx" ON "defects"("companyId","projectId","updatedAt","id");
