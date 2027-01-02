ALTER TABLE "project_automation_reports"
  ADD COLUMN "source" VARCHAR(20) NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "sourceId" VARCHAR(64);
ALTER TABLE "project_automation_reports" ADD CONSTRAINT "project_automation_report_provenance_check"
  CHECK (("source" = 'MANUAL' AND "sourceId" IS NULL) OR ("source" = 'SIGNED_RUNNER' AND "sourceId" IS NOT NULL AND char_length("sourceId") BETWEEN 24 AND 64));
