# Implementation Plan: Module 5 - Subscription Management (SA-028 to SA-036)

## Overview
This module implements 9 administrative endpoints for complete subscription lifecycle management including listing, CRUD operations, plan changes, status control, manual renewals, event history, and expiration alerts. The implementation follows the existing pattern established in the plans module (SA-020 to SA-027).

**Pattern Reference:** `src/module/admin/plans/` (routes, controller, service, repository layered architecture)

**Key Business Rules:**
- One active subscription per company (enforced at database + service layer)
- Plan change validation (verify plan exists and is ACTIVE before switching)
- Renewal calculation based on billing interval (monthly adds 1 month, annual adds 1 year to currentPeriodEnd)
- Status transitions follow subscription lifecycle state machine (TRIALING → ACTIVE, ACTIVE → PAST_DUE → CANCELLED, etc.)
- All subscription state changes create immutable SubscriptionEvent audit records

---

## Implementation Steps

- [ ] 1. Create subscription module directory structure and base files (`subscriptions.routes.js`, `subscriptions.controller.js`, `subscriptions.service.js`, `subscriptions.repository.js`).
      Files: 
      - `src/module/admin/subscriptions/subscriptions.routes.js`
      - `src/module/admin/subscriptions/subscriptions.controller.js`
      - `src/module/admin/subscriptions/subscriptions.service.js`
      - `src/module/admin/subscriptions/subscriptions.repository.js`
      Verify: Files created successfully; `node src/server.js` starts without syntax errors.

- [ ] 2. Implement SA-028: GET /admin/subscriptions - List subscriptions with pagination, search (by company name), filter (by status, planId, billingInterval), and sorting (by createdAt, status, currentPeriodEnd). Include company and plan details in response. Use the pattern from `plans.routes.js` list endpoint with proper schema validation.
      Files:
      - `src/module/admin/subscriptions/subscriptions.repository.js` (getSubscriptions with Prisma query)
      - `src/module/admin/subscriptions/subscriptions.service.js` (listSubscriptions with validation and pagination logic)
      - `src/module/admin/subscriptions/subscriptions.controller.js` (listSubscriptionsHandler)
      - `src/module/admin/subscriptions/subscriptions.routes.js` (GET / route with query schema)
      Verify: `curl -X GET "http://localhost:3000/api/v1/admin/subscriptions?page=1&limit=10" -H "Authorization: Bearer <admin_token>"` returns paginated subscriptions with 200 status.

- [ ] 3. Implement SA-029: GET /admin/subscriptions/:id - Get subscription details with full company info, plan details, features, limits, and recent 10 subscription events (ordered by createdAt desc). Return 404 if subscription not found. UUID validation on params.
      Files:
      - `src/module/admin/subscriptions/subscriptions.repository.js` (getSubscriptionById with includes)
      - `src/module/admin/subscriptions/subscriptions.service.js` (getSubscriptionDetails with UUID validation)
      - `src/module/admin/subscriptions/subscriptions.controller.js` (getSubscriptionDetailsHandler)
      - `src/module/admin/subscriptions/subscriptions.routes.js` (GET /:id route)
      Verify: `curl -X GET "http://localhost:3000/api/v1/admin/subscriptions/<valid_uuid>" -H "Authorization: Bearer <admin_token>"` returns subscription details with events; invalid UUID returns 400; non-existent ID returns 404.

- [ ] 4. Implement SA-030: POST /admin/subscriptions - Create subscription for a company. Validate that company exists and does NOT have an active subscription (status in ['ACTIVE', 'TRIALING', 'PAST_DUE']). Validate plan exists and status is ACTIVE. Calculate trialStart/trialEnd from plan.trialDays. Set currentPeriodStart to now, currentPeriodEnd based on billingInterval. Create CREATED or TRIAL_STARTED SubscriptionEvent. Use Prisma transaction.
      Files:
      - `src/validators/admin.validator.js` (createSubscriptionSchema with companyId, planId, billingInterval validation)
      - `src/module/admin/subscriptions/subscriptions.repository.js` (createSubscription transaction)
      - `src/module/admin/subscriptions/subscriptions.service.js` (createSubscription with business logic validation)
      - `src/module/admin/subscriptions/subscriptions.controller.js` (createSubscriptionHandler)
      - `src/module/admin/subscriptions/subscriptions.routes.js` (POST / route)
      Verify: `curl -X POST "http://localhost:3000/api/v1/admin/subscriptions" -H "Authorization: Bearer <admin_token>" -H "Content-Type: application/json" -d '{"companyId":"<uuid>","planId":"<uuid>","billingInterval":"MONTHLY"}'` creates subscription and returns 201; duplicate active subscription returns 409; invalid company/plan returns 404.

- [ ] 5. Implement SA-031: PATCH /admin/subscriptions/:id - Update subscription fields (partial update). Allow updating: provider, providerCustomerId, providerSubscriptionId, trialStart, trialEnd, currentPeriodStart, currentPeriodEnd, cancelAtPeriodEnd. Do NOT allow status or planId changes (those have dedicated endpoints). Validate subscription exists. Return 404 if not found.
      Files:
      - `src/validators/admin.validator.js` (updateSubscriptionSchema with optional fields)
      - `src/module/admin/subscriptions/subscriptions.repository.js` (updateSubscription)
      - `src/module/admin/subscriptions/subscriptions.service.js` (updateSubscription with validation)
      - `src/module/admin/subscriptions/subscriptions.controller.js` (updateSubscriptionHandler)
      - `src/module/admin/subscriptions/subscriptions.routes.js` (PATCH /:id route)
      Verify: `curl -X PATCH "http://localhost:3000/api/v1/admin/subscriptions/<uuid>" -H "Authorization: Bearer <admin_token>" -H "Content-Type: application/json" -d '{"provider":"STRIPE","providerCustomerId":"cus_123"}'` updates subscription and returns 200; invalid UUID returns 400; non-existent ID returns 404.

- [ ] 6. Implement SA-032: PATCH /admin/subscriptions/:id/plan - Change subscription plan with validation. Validate that newPlanId exists and plan status is ACTIVE. Update planId, create UPGRADED or DOWNGRADED SubscriptionEvent (compare new plan priceMonthly with old plan priceMonthly to determine event type), store previousPlanId and newPlanId in event metadata. Use Prisma transaction to update subscription and create event atomically.
      Files:
      - `src/validators/admin.validator.js` (changeSubscriptionPlanSchema with newPlanId required)
      - `src/module/admin/subscriptions/subscriptions.repository.js` (changeSubscriptionPlan transaction)
      - `src/module/admin/subscriptions/subscriptions.service.js` (changeSubscriptionPlan with plan validation)
      - `src/module/admin/subscriptions/subscriptions.controller.js` (changeSubscriptionPlanHandler)
      - `src/module/admin/subscriptions/subscriptions.routes.js` (PATCH /:id/plan route)
      Verify: `curl -X PATCH "http://localhost:3000/api/v1/admin/subscriptions/<uuid>/plan" -H "Authorization: Bearer <admin_token>" -H "Content-Type: application/json" -d '{"newPlanId":"<uuid>"}'` changes plan and creates event with 200 status; invalid plan returns 404.

- [ ] 7. Implement SA-033: PATCH /admin/subscriptions/:id/status - Change subscription status with state machine validation. Implement valid transitions map: TRIALING→[ACTIVE,EXPIRED,CANCELLED], ACTIVE→[PAST_DUE,PAUSED,CANCELLED], PAST_DUE→[ACTIVE,CANCELLED,EXPIRED], PAUSED→[ACTIVE,CANCELLED], CANCELLED→[], EXPIRED→[]. Create corresponding SubscriptionEvent (ACTIVATED, CANCELLED, PAUSED, RESUMED, EXPIRED). If transitioning to CANCELLED, set cancelledAt to now. Transaction for atomic update.
      Files:
      - `src/validators/admin.validator.js` (changeSubscriptionStatusSchema with status enum)
      - `src/module/admin/subscriptions/subscriptions.repository.js` (changeSubscriptionStatus transaction)
      - `src/module/admin/subscriptions/subscriptions.service.js` (changeSubscriptionStatus with state machine validation)
      - `src/module/admin/subscriptions/subscriptions.controller.js` (changeSubscriptionStatusHandler)
      - `src/module/admin/subscriptions/subscriptions.routes.js` (PATCH /:id/status route)
      Verify: `curl -X PATCH "http://localhost:3000/api/v1/admin/subscriptions/<uuid>/status" -H "Authorization: Bearer <admin_token>" -H "Content-Type: application/json" -d '{"status":"ACTIVE"}'` changes status with 200; invalid transition returns 400 with error message.

- [ ] 8. Implement SA-034: POST /admin/subscriptions/:id/renew - Manual subscription renewal. Validate subscription exists and current status is ACTIVE or PAST_DUE (cannot renew CANCELLED or EXPIRED). Calculate new period: set currentPeriodStart to current currentPeriodEnd, add 1 month (MONTHLY) or 1 year (ANNUAL) to get new currentPeriodEnd. Set status to ACTIVE. Create RENEWED SubscriptionEvent with metadata containing old and new period dates. Use transaction.
      Files:
      - `src/module/admin/subscriptions/subscriptions.repository.js` (renewSubscription transaction)
      - `src/module/admin/subscriptions/subscriptions.service.js` (renewSubscription with status and calculation logic)
      - `src/module/admin/subscriptions/subscriptions.controller.js` (renewSubscriptionHandler)
      - `src/module/admin/subscriptions/subscriptions.routes.js` (POST /:id/renew route)
      Verify: `curl -X POST "http://localhost:3000/api/v1/admin/subscriptions/<uuid>/renew" -H "Authorization: Bearer <admin_token>"` renews subscription and returns 200 with updated periods; attempt on CANCELLED subscription returns 400.

- [ ] 9. Implement SA-035: GET /admin/subscriptions/:id/events - Get subscription event history with pagination. Return events ordered by createdAt desc. Include eventType, metadata, previousPlanId, newPlanId, providerEventId. Default limit 50, max 100. Return 404 if subscription not found.
      Files:
      - `src/module/admin/subscriptions/subscriptions.repository.js` (getSubscriptionEvents with pagination)
      - `src/module/admin/subscriptions/subscriptions.service.js` (getSubscriptionEvents)
      - `src/module/admin/subscriptions/subscriptions.controller.js` (getSubscriptionEventsHandler)
      - `src/module/admin/subscriptions/subscriptions.routes.js` (GET /:id/events route with query schema)
      Verify: `curl -X GET "http://localhost:3000/api/v1/admin/subscriptions/<uuid>/events?page=1&limit=20" -H "Authorization: Bearer <admin_token>"` returns paginated events with 200; invalid subscription ID returns 404.

- [ ] 10. Implement SA-036: GET /admin/subscriptions/expiring - Get subscriptions expiring soon (alert endpoint). Accept query param `withinDays` (default 7, max 90). Filter subscriptions where status is ACTIVE or TRIALING and currentPeriodEnd is between now and now+withinDays. Order by currentPeriodEnd asc. Include company and plan details. Return paginated results.
      Files:
      - `src/module/admin/subscriptions/subscriptions.repository.js` (getExpiringSubscriptions with date range filter)
      - `src/module/admin/subscriptions/subscriptions.service.js` (getExpiringSubscriptions with withinDays validation)
      - `src/module/admin/subscriptions/subscriptions.controller.js` (getExpiringSubscriptionsHandler)
      - `src/module/admin/subscriptions/subscriptions.routes.js` (GET /expiring route - MUST be defined before /:id route to avoid path conflict)
      Verify: `curl -X GET "http://localhost:3000/api/v1/admin/subscriptions/expiring?withinDays=14" -H "Authorization: Bearer <admin_token>"` returns subscriptions expiring within 14 days with 200 status.

- [ ] 11. Register subscription routes in the main server file. Import `subscriptions.routes.js` and register with prefix `/api/v1/admin/subscriptions`. Ensure the module is loaded after admin auth plugin and before server start.
      Files: `src/server.js`
      Verify: `node src/server.js` starts successfully and logs route registration; check Swagger docs at `http://localhost:3000/docs` shows all 9 subscription endpoints under "Admin Subscriptions" tag.

- [ ] 12. Add comprehensive validation schemas to `admin.validator.js` for all subscription endpoints. Schemas needed: createSubscriptionSchema, updateSubscriptionSchema, changeSubscriptionPlanSchema, changeSubscriptionStatusSchema. Use zod with proper type checking, required fields, enum validation for status and billingInterval, and UUID format validation.
      Files: `src/validators/admin.validator.js`
      Verify: Run existing validator tests if available; manually test each endpoint with invalid payloads (missing required fields, invalid UUIDs, invalid enum values) and confirm proper 400 error responses with validation messages.

- [ ] 13. Integration testing across all 9 endpoints. Test complete subscription lifecycle: create subscription for company → verify in list → get details → update provider info → change plan → check events → change status to PAUSED then back to ACTIVE → manual renew → verify expiring list → get full event history. Ensure all operations create proper audit events and maintain data consistency.
      Files: Manual testing or create `tests/integration/subscriptions.test.js` (if test infrastructure exists)
      Verify: Complete lifecycle test passes; all endpoints return expected status codes and data structures; Prisma Studio shows correct subscription records, events, and timestamps; no orphaned records or missing audit trails.

---

## Database Schema Reference

**Models Used:**
- `Subscription` (main entity)
- `SubscriptionEvent` (audit log)
- `Company` (relation)
- `Plan` (relation)
- `Invoice` (relation, not modified in this module)
- `Payment` (relation, not modified in this module)

**Enums:**
- `SubscriptionStatus`: TRIALING, PAST_DUE, PAUSED, ACTIVE, CANCELLED, EXPIRED
- `BillingInterval`: MONTHLY, ANNUAL
- `SubscriptionEventType`: CREATED, ACTIVATED, UPGRADED, DOWNGRADED, RENEWED, PAYMENT_SUCCESS, PAYMENT_FAILED, CANCELLED, PAUSED, RESUMED, EXPIRED, TRIAL_STARTED, TRIAL_ENDED

**Key Fields:**
- `currentPeriodStart`, `currentPeriodEnd`: Define billing period boundaries
- `trialStart`, `trialEnd`: Trial period tracking (nullable)
- `cancelledAt`: Timestamp when subscription was cancelled (nullable)
- `cancelAtPeriodEnd`: Boolean flag for deferred cancellation

---

## Testing Strategy

1. **Unit tests** for service layer business logic (plan validation, status transitions, renewal calculations)
2. **Integration tests** for repository layer (Prisma queries, transactions, event creation)
3. **E2E tests** for complete workflows (create → modify → renew → expire lifecycle)
4. **Validation tests** for all Zod schemas with edge cases
5. **Security tests** ensuring requireAdmin middleware protects all routes

---

## Documentation Requirements

- Add inline JSDoc comments to all functions
- Update Swagger schemas with detailed descriptions and examples
- Document valid status transition matrix in service file
- Add example curl commands in route comments
- Update README or API docs with subscription management endpoints

---

## Notes

- Follow exact pattern from `src/module/admin/plans/` for consistency
- All subscription state changes MUST create SubscriptionEvent records
- Use Prisma transactions for operations that modify multiple tables
- Implement proper error handling with specific error codes (SUBSCRIPTION_NOT_FOUND, INVALID_STATUS_TRANSITION, PLAN_NOT_FOUND, COMPANY_HAS_ACTIVE_SUBSCRIPTION)
- Return standardized response format: `{ success, message, data/code }`
- Date calculations for renewal use native JavaScript Date methods
- Expiring subscriptions query uses `gte` and `lte` operators on currentPeriodEnd
- Route order matters: `/expiring` must be defined before `/:id` to prevent route collision
