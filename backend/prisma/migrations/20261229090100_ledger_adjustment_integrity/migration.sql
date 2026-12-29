ALTER TABLE "project_ledger_entries"
  ADD COLUMN "receiptId" UUID,
  ADD COLUMN "statementReference" VARCHAR(120),
  ADD COLUMN "reconciledAt" TIMESTAMP(3),
  ADD COLUMN "reconciledById" UUID;
ALTER TABLE "project_ledger_entries" DROP CONSTRAINT "project_ledger_entries_invoice_check";
ALTER TABLE "project_ledger_entries"
  ADD CONSTRAINT "project_ledger_entries_invoice_check" CHECK (("kind" IN ('PAYMENT','CREDIT_NOTE','REFUND')) = ("invoiceId" IS NOT NULL)),
  ADD CONSTRAINT "project_ledger_entries_receipt_check" CHECK (("kind" = 'REFUND') = ("receiptId" IS NOT NULL)),
  ADD CONSTRAINT "project_ledger_entries_reconciliation_check" CHECK (
    ("statementReference" IS NULL AND "reconciledAt" IS NULL AND "reconciledById" IS NULL)
    OR ("kind" IN ('PAYMENT','REFUND') AND "statementReference" IS NOT NULL AND "reconciledAt" IS NOT NULL AND "reconciledById" IS NOT NULL)
  ),
  ADD CONSTRAINT "project_ledger_entries_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "project_ledger_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "project_ledger_entries_companyId_statementReference_key" ON "project_ledger_entries"("companyId","statementReference");
CREATE INDEX "project_ledger_entries_companyId_receiptId_idx" ON "project_ledger_entries"("companyId","receiptId");
