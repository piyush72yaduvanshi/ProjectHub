-- CreateEnum
CREATE TYPE "WorkLogStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "task_work_logs" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3) NOT NULL,
    "minutes" INTEGER NOT NULL,
    "note" TEXT,
    "status" "WorkLogStatus" NOT NULL DEFAULT 'SUBMITTED',
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_work_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "task_work_logs_companyId_authorId_startedAt_endedAt_idx" ON "task_work_logs"("companyId", "authorId", "startedAt", "endedAt");

-- CreateIndex
CREATE INDEX "task_work_logs_companyId_projectId_startedAt_id_idx" ON "task_work_logs"("companyId", "projectId", "startedAt", "id");

-- CreateIndex
CREATE INDEX "task_work_logs_companyId_projectId_status_idx" ON "task_work_logs"("companyId", "projectId", "status");

-- AddForeignKey
ALTER TABLE "task_work_logs" ADD CONSTRAINT "task_work_logs_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_work_logs" ADD CONSTRAINT "task_work_logs_companyId_projectId_fkey" FOREIGN KEY ("companyId", "projectId") REFERENCES "projects"("companyId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_work_logs" ADD CONSTRAINT "task_work_logs_companyId_projectId_taskId_fkey" FOREIGN KEY ("companyId", "projectId", "taskId") REFERENCES "tasks"("companyId", "projectId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_work_logs" ADD CONSTRAINT "task_work_logs_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_work_logs" ADD CONSTRAINT "task_work_logs_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


ALTER TABLE "task_work_logs" ADD CONSTRAINT "task_work_logs_valid_interval_check"
  CHECK ("endedAt" > "startedAt" AND "minutes" BETWEEN 1 AND 720 AND EXTRACT(EPOCH FROM ("endedAt"-"startedAt")) = "minutes"*60);
ALTER TABLE "task_work_logs" ADD CONSTRAINT "task_work_logs_independent_reviewer_check"
  CHECK ("reviewedById" IS NULL OR "reviewedById" <> "authorId");
