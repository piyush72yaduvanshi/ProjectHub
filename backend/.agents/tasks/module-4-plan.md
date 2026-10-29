# Implementation Plan: Module 4 - Plan Management (SA-020 to SA-027)

> **Context:** This module implements 8 admin endpoints for managing subscription plans, features, and limits in the ProjectHub SaaS billing system. The implementation follows the established patterns from the company management module.

---

## Project Context Summary

**Tech Stack:**
- **Backend:** Fastify v5 + Prisma ORM + PostgreSQL
- **Language:** JavaScript (ES Modules)
- **Authentication:** JWT-based admin authentication via `fastify.requireAdmin` middleware
- **Validation:** Zod schemas
- **Response Format:** Standardized `successResponse()` and `errorResponse()` utilities
- **Architecture:** Layered - Routes → Controller → Service → Repository

**Database Models:**
- `Plan` - Subscription plans (DRAFT/ACTIVE/ARCHIVED status)
- `Feature` - Master feature catalog (BOOLEAN/LIMIT types)
- `PlanFeature` - Many-to-many link with JSON value configuration
- `PlanLimit` - Quantitative limits per plan (COUNT/STORAGE_BYTES/TOKENS/CREDITS/REQUESTS)
- `Subscription` - Active company subscriptions (must check before plan deletion)

**Key Conventions from Codebase:**
- Route files define Fastify routes with complete OpenAPI schema documentation
- Controllers handle HTTP requests/responses and error mapping
- Services contain business logic and Zod validation
- Repositories execute Prisma database queries
- UUID validation using regex pattern from company.service.js
- Pagination defaults: page=1, limit=10, max=100
- Admin actions logged to `PlatformAuditLog` via `createAuditLog()`
- Status transitions validated in service layer
- Cascading deletes handled via Prisma schema `onDelete: Cascade`

**Build & Test Commands:**
- Build: `npm start` (runs `node src/server.js`)
- Dev: `npm run dev` (runs with --watch flag)
- Database: `npm run prisma:generate` then `npm run prisma:push`
- No formal test framework detected - verification via manual API testing using Swagger UI at `http://localhost:3000/docs`

---

## Implementation Steps

### Phase 1: Database & Validation Layer

- [ ] **1. Create Zod validation schemas for plan management in `src/validators/admin.validator.js`**
      
      Add the following schemas following existing patterns:
      - `createPlanSchema` - name (2-100 chars), code (unique, uppercase), description (optional), priceMonthly, priceYearly (Decimal), currency (default "INR"), trialDays (int, default 0), isPublic (boolean, default true)
      - `updatePlanSchema` - all fields optional except ID
      - `changePlanStatusSchema` - status enum ['DRAFT', 'ACTIVE', 'ARCHIVED']
      - `listPlansQuerySchema` - pagination + search (string), status filter, sortBy ['createdAt', 'name', 'status', 'priceMonthly'], sortOrder ['asc', 'desc']
      - `addPlanFeatureSchema` - featureId (UUID), value (JSON object)
      - `createPlanLimitSchema` - code (string), name (string), type enum ['COUNT', 'STORAGE_BYTES', 'TOKENS', 'CREDITS', 'REQUESTS'], limitValue (bigint as string), resetPeriod (optional string)
      - `updatePlanLimitSchema` - same fields as create, all optional
      
      Files: `src/validators/admin.validator.js`
      
      Verify: Run `node src/server.js` and confirm no syntax errors in logs.

- [ ] **2. Generate unique plan slug utility in repository layer**
      
      Add `generateUniquePlanSlug(name)` function to the new plan repository following the `generateUniqueSlug` pattern from `company.repository.js` (lowercase, strip special chars, append counter if duplicate).
      
      Files: `src/module/admin/plans/plans.repository.js` (new file)
      
      Verify: Run `node src/server.js` and confirm server starts without errors.

### Phase 2: Repository Layer (Database Queries)

- [ ] **3. Create plans repository with CRUD queries**
      
      Create `src/module/admin/plans/plans.repository.js` with these functions following `company.repository.js` patterns:
      - `getPlans({ page, limit, search, status, sortBy, sortOrder })` - search by name/code, filter by status, return { plans, total }
      - `getPlanById(planId)` - select plan with included features and limits arrays
      - `getPlanByIdWithDetails(planId)` - include `_count` of active subscriptions
      - `createPlan(data)` - insert plan with generated slug
      - `updatePlanById(planId, data)` - update editable fields only
      - `updatePlanStatus(planId, status)` - return old and new status
      - `deletePlanById(planId)` - delete plan (will cascade to PlanFeature and PlanLimit via Prisma schema)
      - `checkActivePlanSubscriptions(planId)` - count subscriptions with status in ['ACTIVE', 'TRIALING', 'PAST_DUE']
      - `addFeatureToPlan(planId, featureId, value)` - upsert PlanFeature record
      - `removeFeatureFromPlan(planId, featureId)` - delete PlanFeature record
      - `getPlanLimits(planId)` - get all PlanLimit records for a plan
      - `createPlanLimit(planId, data)` - insert new limit with unique constraint [planId, code]
      - `updatePlanLimit(limitId, data)` - update existing limit
      - `deletePlanLimit(limitId)` - delete limit record
      
      Files: `src/module/admin/plans/plans.repository.js` (new file)
      
      Verify: Run `node src/server.js` and confirm no import/syntax errors.

### Phase 3: Service Layer (Business Logic)

- [ ] **4. Create plans service with business logic and validations**
      
      Create `src/module/admin/plans/plans.service.js` following `company.service.js` patterns:
      
      Business rules to implement:
      - Status transitions: DRAFT→ACTIVE, DRAFT→ARCHIVED, ACTIVE→ARCHIVED (no other transitions allowed)
      - Cannot delete plan with active subscriptions (status ACTIVE, TRIALING, or PAST_DUE) - throw error with count
      - Validate featureId exists in Feature table before adding to plan
      - Validate plan exists before managing features/limits
      - UUID validation using regex pattern from company.service.js
      - Generate unique slug from plan name on create
      - Log all mutations to PlatformAuditLog via `createAuditLog()` from auth.repository.js
      
      Functions to implement:
      - `listPlans(query)` - parse/validate query params, call repository, return paginated response
      - `getPlanDetails(planId)` - validate UUID, fetch plan with features/limits/subscription count
      - `createPlan(adminId, data, context)` - validate schema, generate slug, create plan, audit log
      - `updatePlan(adminId, planId, data, context)` - validate UUID+schema, update, audit log
      - `changePlanStatus(adminId, planId, status, context)` - validate UUID+status+transition rules, update, audit log
      - `deletePlan(adminId, planId, context)` - validate UUID, check subscriptions, delete, audit log
      - `addPlanFeature(adminId, planId, featureId, value, context)` - validate UUIDs+feature exists, upsert, audit log
      - `removePlanFeature(adminId, planId, featureId, context)` - validate UUIDs, delete, audit log
      - `getPlanLimits(planId)` - validate UUID, fetch limits
      - `createPlanLimit(adminId, planId, data, context)` - validate UUID+schema, check duplicate code, create, audit log
      - `updatePlanLimit(adminId, limitId, data, context)` - validate UUID+schema, update, audit log
      - `deletePlanLimit(adminId, limitId, context)` - validate UUID, delete, audit log
      
      Files: `src/module/admin/plans/plans.service.js` (new file)
      
      Verify: Run `node src/server.js` and confirm no errors.

### Phase 4: Controller Layer (HTTP Handlers)

- [ ] **5. Create plans controller with HTTP request handlers**
      
      Create `src/module/admin/plans/plans.controller.js` following `company.controller.js` error handling patterns:
      
      Implement these handlers:
      - `listPlansHandler` - GET / - call service.listPlans, return 200 with successResponse
      - `getPlanDetailsHandler` - GET /:id - call service.getPlanDetails, handle 404/400, return 200
      - `createPlanHandler` - POST / - extract admin.id, call service.createPlan, handle 400/409, return 201
      - `updatePlanHandler` - PATCH /:id - call service.updatePlan, handle 400/404/409, return 200
      - `changePlanStatusHandler` - PATCH /:id/status - call service.changePlanStatus, handle 400/404, return 200
      - `deletePlanHandler` - DELETE /:id - call service.deletePlan, handle 400/404/409 (active subscriptions), return 200
      - `addPlanFeatureHandler` - POST /:id/features - call service.addPlanFeature, handle 400/404, return 201
      - `removePlanFeatureHandler` - DELETE /:id/features/:featureId - call service.removePlanFeature, handle 400/404, return 200
      - `getPlanLimitsHandler` - GET /:id/limits - call service.getPlanLimits, handle 400/404, return 200
      - `createPlanLimitHandler` - POST /:id/limits - call service.createPlanLimit, handle 400/404/409, return 201
      - `updatePlanLimitHandler` - PATCH /:id/limits/:limitId - call service.updatePlanLimit, handle 400/404, return 200
      - `deletePlanLimitHandler` - DELETE /:id/limits/:limitId - call service.deletePlanLimit, handle 400/404, return 200
      
      Error handling patterns:
      - ZodError → 400 VALIDATION_ERROR
      - P2002 (unique constraint) → 409 DUPLICATE_ENTRY
      - PLAN_NOT_FOUND → 404
      - INVALID_STATUS_TRANSITION → 400
      - PLAN_HAS_ACTIVE_SUBSCRIPTIONS → 409
      - Invalid UUID → 400 INVALID_PLAN_ID
      - Generic errors → 500 INTERNAL_SERVER_ERROR
      
      Files: `src/module/admin/plans/plans.controller.js` (new file)
      
      Verify: Run `node src/server.js` and confirm no errors.

### Phase 5: Routes Layer (API Endpoints)

- [ ] **6. Create plans routes with complete OpenAPI documentation**
      
      Create `src/module/admin/plans/plans.routes.js` following the comprehensive schema pattern from `company.routes.js`:
      
      Define these routes (all with `preHandler: [fastify.requireAdmin]`):
      
      - **SA-020:** `GET /` - List plans with query params (page, limit, search, status, sortBy, sortOrder)
      - **SA-021:** `GET /:id` - Get plan details with params (id: uuid)
      - **SA-022:** `POST /` - Create plan with body schema (name, code, description, priceMonthly, priceYearly, currency, trialDays, isPublic)
      - **SA-023:** `PATCH /:id` - Update plan with params (id) + partial body schema
      - **SA-024:** `PATCH /:id/status` - Change status with params (id) + body (status enum)
      - **SA-025:** `DELETE /:id` - Delete plan with params (id: uuid)
      - **SA-026a:** `POST /:id/features` - Add feature with params (id) + body (featureId, value)
      - **SA-026b:** `DELETE /:id/features/:featureId` - Remove feature with params (id, featureId)
      - **SA-027a:** `GET /:id/limits` - Get plan limits with params (id: uuid)
      - **SA-027b:** `POST /:id/limits` - Create limit with params (id) + body (code, name, type, limitValue, resetPeriod)
      - **SA-027c:** `PATCH /:id/limits/:limitId` - Update limit with params (id, limitId) + partial body
      - **SA-027d:** `DELETE /:id/limits/:limitId` - Delete limit with params (id, limitId)
      
      Each route must include:
      - OpenAPI `tags: ['Admin Plans']`
      - Summary and description
      - Full schema for params, querystring, body
      - Response schemas for 200/201/400/404/409/500 with example codes and messages
      
      Files: `src/module/admin/plans/plans.routes.js` (new file)
      
      Verify: Run `node src/server.js` and confirm no errors.

### Phase 6: Integration & Server Registration

- [ ] **7. Register plans routes in main server file**
      
      Add plans routes import and registration to `src/server.js`:
      - Import: `import adminPlansRoutes from './module/admin/plans/plans.routes.js';`
      - Register: `await fastify.register(adminPlansRoutes, { prefix: '/api/v1/admin/plans' });`
      
      Place the registration after other admin routes (after adminUsersRoutes, before the startup hook).
      
      Files: `src/server.js`
      
      Verify: Run `npm run dev` and confirm server starts successfully. Check logs for route registration at `/api/v1/admin/plans`.

### Phase 7: End-to-End Testing

- [ ] **8. Manual API testing via Swagger UI for all 8 endpoint groups**
      
      Test sequence (requires platform admin authentication token):
      
      1. **Create Plan (SA-022):** POST /api/v1/admin/plans with test data, verify 201 response and DRAFT status
      2. **List Plans (SA-020):** GET /api/v1/admin/plans, verify new plan appears in list
      3. **Get Plan Details (SA-021):** GET /api/v1/admin/plans/:id, verify features/limits arrays and subscription count
      4. **Update Plan (SA-023):** PATCH /api/v1/admin/plans/:id, change name/price, verify 200 response
      5. **Change Status to ACTIVE (SA-024):** PATCH /api/v1/admin/plans/:id/status with status=ACTIVE, verify transition allowed
      6. **Add Feature (SA-026):** POST /api/v1/admin/plans/:id/features with valid featureId, verify 201
      7. **Create Limit (SA-027):** POST /api/v1/admin/plans/:id/limits with test limit data, verify 201
      8. **Get Plan Limits (SA-027):** GET /api/v1/admin/plans/:id/limits, verify limit appears
      9. **Update Limit (SA-027):** PATCH /api/v1/admin/plans/:id/limits/:limitId, verify 200
      10. **Try Delete Plan with Subscription:** Create subscription for plan, try DELETE, verify 409 error
      11. **Delete Limit (SA-027):** DELETE /api/v1/admin/plans/:id/limits/:limitId, verify 200
      12. **Remove Feature (SA-026):** DELETE /api/v1/admin/plans/:id/features/:featureId, verify 200
      13. **Archive Plan (SA-024):** PATCH /api/v1/admin/plans/:id/status with status=ARCHIVED, verify transition
      14. **Delete Archived Plan (SA-025):** DELETE /api/v1/admin/plans/:id (with no subscriptions), verify 200
      15. **Validation Tests:** Try invalid UUIDs, invalid status transitions, duplicate codes - verify 400/409 errors
      
      Access Swagger UI at `http://localhost:3000/docs` and navigate to "Admin Plans" tag.
      
      Files: Manual testing, no files modified
      
      Verify: All endpoints return expected status codes and response structures. Check PlatformAuditLog table for mutation audit entries.

---

## Dependencies & Constraints

**Prerequisites:**
- Prisma models already exist in `prisma/schema.prisma` (Plan, Feature, PlanFeature, PlanLimit)
- Admin authentication middleware (`fastify.requireAdmin`) already configured
- Audit logging function (`createAuditLog`) available in `src/module/admin/auth/auth.repository.js`
- Response utilities (`successResponse`, `errorResponse`) exist in `src/utils/response.js`

**External Dependencies:**
- Feature records must exist in database before adding to plans (may need seed script)
- Cannot test subscription checks without company/subscription data

**Status Transition Rules:**
```
DRAFT → ACTIVE ✓
DRAFT → ARCHIVED ✓
ACTIVE → ARCHIVED ✓
ARCHIVED → * ✗ (no transitions from archived)
ACTIVE → DRAFT ✗ (not allowed)
```

**Deletion Rules:**
- Can delete plan ONLY if no active subscriptions (status: ACTIVE, TRIALING, PAST_DUE)
- PlanFeature and PlanLimit cascade delete automatically (Prisma schema)

---

## Implementation Notes

**Design Decisions:**

1. **Feature Management as Separate Endpoints:** Feature addition/removal uses dedicated POST/DELETE endpoints rather than embedding in plan updates, following REST principles for relationship management.

2. **Limits as Sub-resource:** Plan limits managed via `/plans/:id/limits` sub-routes with full CRUD, allowing granular control over quota definitions.

3. **Status Immutability:** Once ARCHIVED, plans cannot transition to other states - this prevents accidental reactivation of deprecated plans.

4. **Subscription Safety Check:** Plan deletion checks for subscriptions in ACTIVE, TRIALING, and PAST_DUE states (not just ACTIVE) to prevent data integrity issues during grace periods.

5. **Slug Generation:** Plan slugs auto-generated from name (like company slugs) for URL-friendly identifiers, with uniqueness enforced via counter suffix.

6. **Audit Logging:** All mutations logged to PlatformAuditLog with admin ID, IP, user agent for compliance and debugging.

**Security Considerations:**
- All endpoints require platform admin authentication via `fastify.requireAdmin`
- UUID format validation prevents SQL injection via malformed IDs
- Zod schemas prevent type coercion attacks
- Status transitions validated to prevent unauthorized state changes

**Performance Considerations:**
- List endpoint uses pagination (max 100 items per page)
- Plan details query uses single query with includes (no N+1)
- Subscription count check runs before expensive delete operation

---

## Success Criteria

✅ All 8 endpoint groups (SA-020 to SA-027) implemented and functional
✅ Complete OpenAPI documentation visible in Swagger UI
✅ Status transition validation prevents invalid state changes
✅ Subscription safety check prevents plan deletion with active customers
✅ All mutations logged to PlatformAuditLog with admin context
✅ Error responses follow standardized format with appropriate HTTP codes
✅ Server starts without errors and routes registered at `/api/v1/admin/plans`
✅ Manual testing via Swagger UI passes all test scenarios

---

## File Manifest

**New Files Created:**
1. `src/module/admin/plans/plans.routes.js` - Fastify route definitions with OpenAPI schemas
2. `src/module/admin/plans/plans.controller.js` - HTTP request handlers with error mapping
3. `src/module/admin/plans/plans.service.js` - Business logic, validation, status transitions
4. `src/module/admin/plans/plans.repository.js` - Prisma database queries

**Modified Files:**
1. `src/validators/admin.validator.js` - Added 7 new Zod validation schemas
2. `src/server.js` - Added plans routes registration

**Total:** 4 new files, 2 modified files

