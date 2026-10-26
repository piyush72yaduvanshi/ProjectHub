-- Add partial unique index to prevent multiple active subscriptions per company
-- This constraint ensures only one subscription with status ACTIVE, TRIALING, or PAST_DUE can exist per company
CREATE UNIQUE INDEX "unique_active_subscription_per_company" 
ON "subscriptions"("companyId") 
WHERE "status" IN ('ACTIVE', 'TRIALING', 'PAST_DUE');
