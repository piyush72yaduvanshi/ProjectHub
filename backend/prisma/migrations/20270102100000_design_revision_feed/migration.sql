CREATE TABLE "project_design_revision_events" (
  "id" UUID NOT NULL,
  "companyId" UUID NOT NULL,
  "projectId" UUID NOT NULL,
  "hookId" VARCHAR(64) NOT NULL,
  "requestId" UUID NOT NULL,
  "payloadDigest" CHAR(64) NOT NULL,
  "revision" VARCHAR(120) NOT NULL,
  "changedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "project_design_revision_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "project_design_revision_events_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "project_design_revision_events_companyId_projectId_fkey" FOREIGN KEY ("companyId","projectId") REFERENCES "projects"("companyId","id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "design_revision_request_key" ON "project_design_revision_events"("companyId","projectId","requestId");
CREATE INDEX "design_revision_project_date_idx" ON "project_design_revision_events"("companyId","projectId","changedAt");
