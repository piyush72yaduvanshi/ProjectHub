CREATE TYPE "ProjectLedgerKind" AS ENUM ('INVOICE', 'PAYMENT', 'EXPENSE');
CREATE TABLE "project_ledger_entries" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "clientId" UUID,
    "requestId" UUID NOT NULL,
    "kind" "ProjectLedgerKind" NOT NULL,
    "reference" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "effectiveAt" TIMESTAMP(3) NOT NULL,
    "invoiceId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "project_ledger_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "project_ledger_entries_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "project_ledger_entries_invoice_check" CHECK (("kind" = 'PAYMENT') = ("invoiceId" IS NOT NULL)),
    CONSTRAINT "project_ledger_entries_client_check" CHECK (("kind" <> 'EXPENSE') = ("clientId" IS NOT NULL))
);
CREATE UNIQUE INDEX "project_ledger_entries_companyId_requestId_key" ON "project_ledger_entries"("companyId", "requestId");
CREATE UNIQUE INDEX "project_ledger_entries_companyId_kind_reference_key" ON "project_ledger_entries"("companyId", "kind", "reference");
CREATE INDEX "project_ledger_entries_companyId_projectId_kind_idx" ON "project_ledger_entries"("companyId", "projectId", "kind");
CREATE INDEX "project_ledger_entries_companyId_kind_currency_idx" ON "project_ledger_entries"("companyId", "kind", "currency");
CREATE INDEX "project_ledger_entries_companyId_invoiceId_idx" ON "project_ledger_entries"("companyId", "invoiceId");
ALTER TABLE "project_ledger_entries" ADD CONSTRAINT "project_ledger_entries_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "project_ledger_entries" ADD CONSTRAINT "project_ledger_entries_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "project_ledger_entries" ADD CONSTRAINT "project_ledger_entries_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "project_ledger_entries" ADD CONSTRAINT "project_ledger_entries_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "project_ledger_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "project_ledger_entries_companyId_clientId_kind_idx" ON "project_ledger_entries"("companyId","clientId","kind");
ALTER TABLE "project_ledger_entries" ADD CONSTRAINT "project_ledger_entries_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
