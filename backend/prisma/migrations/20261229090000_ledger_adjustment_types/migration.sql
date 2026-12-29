-- Separate committed migration so PostgreSQL can safely use new enum values.
ALTER TYPE "ProjectLedgerKind" ADD VALUE 'CREDIT_NOTE';
ALTER TYPE "ProjectLedgerKind" ADD VALUE 'REFUND';
