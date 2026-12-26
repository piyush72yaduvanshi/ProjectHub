CREATE TABLE "project_task_rules" (
  "id" UUID NOT NULL,
  "companyId" UUID NOT NULL,
  "projectId" UUID NOT NULL,
  "status" "TaskStatus" NOT NULL,
  "notifyOwner" BOOLEAN NOT NULL DEFAULT false,
  "notifyAssignee" BOOLEAN NOT NULL DEFAULT false,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "project_task_rules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "project_task_rule_status_check" CHECK ("status" IN ('BLOCKED','IN_REVIEW','COMPLETED')),
  CONSTRAINT "project_task_rule_version_check" CHECK ("version" > 0),
  CONSTRAINT "project_task_rules_companyId_projectId_fkey" FOREIGN KEY ("companyId","projectId") REFERENCES "projects"("companyId","id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "project_task_rule_scope_key" ON "project_task_rules"("companyId","projectId","status");
