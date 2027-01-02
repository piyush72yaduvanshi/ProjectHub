CREATE TABLE "project_leave_requests" (
  "id" UUID NOT NULL,
  "companyId" UUID NOT NULL,
  "projectId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "requestId" UUID NOT NULL,
  "startAt" TIMESTAMP(3) NOT NULL,
  "endAt" TIMESTAMP(3) NOT NULL,
  "status" VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  "decidedById" UUID,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "project_leave_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "project_leave_status_check" CHECK (
   ("status" = 'PENDING' AND "decidedById" IS NULL AND "decidedAt" IS NULL) OR
   ("status" IN ('APPROVED','REJECTED','CANCELLED') AND "decidedById" IS NOT NULL AND "decidedAt" IS NOT NULL)
  ),
  CONSTRAINT "project_leave_interval_check" CHECK ("endAt" > "startAt" AND "endAt" <= "startAt" + INTERVAL '31 days'),
  CONSTRAINT "project_leave_requests_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "project_leave_requests_companyId_projectId_fkey" FOREIGN KEY ("companyId","projectId") REFERENCES "projects"("companyId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "project_leave_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "project_leave_request_key" ON "project_leave_requests"("companyId","userId","requestId");
CREATE INDEX "project_leave_project_status_idx" ON "project_leave_requests"("companyId","projectId","status","startAt");
CREATE INDEX "project_leave_member_status_idx" ON "project_leave_requests"("companyId","userId","status","startAt");
