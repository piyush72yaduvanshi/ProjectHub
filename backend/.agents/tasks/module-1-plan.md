# Implementation Plan: Complete Company Management (SA-001 to SA-006)

## Overview
This plan implements 6 company management endpoints for platform admins, following the existing architecture pattern: Request → Route (OpenAPI) → Controller (HTTP) → Service (Business Logic) → Repository (Prisma) → Database.

## Exploration Summary

**Project Type:** Node.js/Fastify REST API with Prisma ORM (PostgreSQL)  
**Build System:** npm  
**Test Framework:** No test framework currently configured  
**Build Command:** `npm run dev` (development with --watch flag)  
**Verification:** Manual testing via Swagger UI at `http://localhost:{PORT}/docs` + database inspection

**Key Patterns Found:**
- All admin routes use `preHandler: [fastify.requireAdmin]` middleware
- Controller methods use `successResponse()` and `errorResponse()` from `utils/response.js`
- UUID validation with regex before Prisma queries
- Audit logging via `createAuditLog()` in `auth.repository.js`
- Status transitions follow CompanyStatus enum: `PENDING → ACTIVE → SUSPENDED → ARCHIVED`
- No Zod validation used in existing company routes (query params validated manually in service layer)
- OpenAPI schemas defined inline in route files for Swagger documentation
- Pagination pattern: `page`, `limit`, `total`, `totalPages` metadata

**Existing Files:**
- `src/module/admin/company/company.routes.js` - GET list, GET :id already implemented
- `src/module/admin/company/company.controller.js` - 2 handlers exist
- `src/module/admin/company/company.service.js` - Business logic with validation
- `src/module/admin/company/company.repository.js` - Prisma queries
- `src/validators/admin.validator.js` - Currently only has login/refresh schemas
- `prisma/schema.prisma` - Company model with all required fields and relations

---

## Implementation Plan

- [ ] 1. **Add Zod validation schemas to admin.validator.js**
      Create validation schemas for: company creation (name, email, phone, optional fields), company update (partial fields), and status change (valid status transitions).
      Files: `src/validators/admin.validator.js`
      Verify: Import the file in Node REPL and test `.parse()` with valid/invalid data

- [ ] 2. **Create repository function: createCompany()**
      Add Prisma query to insert new company with slug generation (lowercase name with hyphens), validate unique slug/email constraints, return created company with id.
      Files: `src/module/admin/company/company.repository.js`
      Verify: Run `npm run dev`, inspect database after calling the endpoint via Swagger UI

- [ ] 3. **Create repository function: updateCompanyById()**
      Add Prisma query to update company fields (exclude status field), check company exists, return updated company.
      Files: `src/module/admin/company/company.repository.js`
      Verify: Run `npm run dev`, inspect database after calling the endpoint via Swagger UI

- [ ] 4. **Create repository function: updateCompanyStatus()**
      Add Prisma query to update only company status field, validate UUID, return company with old and new status for audit logging.
      Files: `src/module/admin/company/company.repository.js`
      Verify: Run `npm run dev`, inspect database after calling the endpoint via Swagger UI

- [ ] 5. **Create repository function: getCompanyUsers()**
      Add Prisma query to fetch users with pagination where `companyId` matches, include user fields (id, name, email, status, role), exclude passwordHash, return users array and total count.
      Files: `src/module/admin/company/company.repository.js`
      Verify: Run `npm run dev`, check response structure via Swagger UI

- [ ] 6. **Create repository function: getCompanyProjects()**
      Add Prisma query to fetch projects with pagination where `companyId` matches, include project fields (id, name, status, stage, createdAt), return projects array and total count.
      Files: `src/module/admin/company/company.repository.js`
      Verify: Run `npm run dev`, check response structure via Swagger UI

- [ ] 7. **Create repository function: getCompanyAuditLogs()**
      Add Prisma query to fetch PlatformAuditLog records where `companyId` matches, include admin relation (name), order by createdAt desc, paginate, return logs array and total count.
      Files: `src/module/admin/company/company.repository.js`
      Verify: Run `npm run dev`, check response structure via Swagger UI

- [ ] 8. **Create service function: createCompany()**
      Validate input with Zod schema (createCompanySchema), generate slug from name (lowercase, replace spaces with hyphens, remove special chars), call repository createCompany(), create audit log with action='COMPANY_CREATED', return created company.
      Files: `src/module/admin/company/company.service.js`
      Verify: Run `npm run dev`, test via Swagger UI with valid/invalid payloads, check audit log in database

- [ ] 9. **Create service function: updateCompany()**
      Validate UUID format, validate input with Zod schema (updateCompanySchema), call repository updateCompanyById(), create audit log with action='COMPANY_UPDATED' including oldValues and newValues, throw 404 if company not found.
      Files: `src/module/admin/company/company.service.js`
      Verify: Run `npm run dev`, test via Swagger UI, verify audit log records old/new values

- [ ] 10. **Create service function: changeCompanyStatus()**
       Validate UUID format, validate status value against VALID_STATUSES array, validate status transition rules (PENDING→ACTIVE, ACTIVE→SUSPENDED, etc.), call repository updateCompanyStatus(), create audit log with action='COMPANY_STATUS_CHANGED', throw 400 for invalid transitions.
       Files: `src/module/admin/company/company.service.js`
       Verify: Run `npm run dev`, test valid and invalid status transitions, check audit logs

- [ ] 11. **Create service function: getCompanyUsers()**
       Validate UUID format, parse and validate pagination params (page ≥1, limit 1-100), call repository getCompanyUsers(), return users array with pagination metadata.
       Files: `src/module/admin/company/company.service.js`
       Verify: Run `npm run dev`, test pagination via Swagger UI with different page/limit values

- [ ] 12. **Create service function: getCompanyProjects()**
       Validate UUID format, parse and validate pagination params (page ≥1, limit 1-100), call repository getCompanyProjects(), return projects array with pagination metadata.
       Files: `src/module/admin/company/company.service.js`
       Verify: Run `npm run dev`, test pagination via Swagger UI with different page/limit values

- [ ] 13. **Create service function: getCompanyActivity()**
       Validate UUID format, parse and validate pagination params (page ≥1, limit 1-100), call repository getCompanyAuditLogs(), return activity logs array with pagination metadata.
       Files: `src/module/admin/company/company.service.js`
       Verify: Run `npm run dev`, test via Swagger UI, verify logs show admin names and timestamps

- [ ] 14. **Create controller handler: createCompanyHandler()**
       Extract request body, call companyService.createCompany() with adminId from req.admin, ipAddress and userAgent from request, handle errors (duplicate email/slug→409, validation→400), return 201 with successResponse.
       Files: `src/module/admin/company/company.controller.js`
       Verify: Run `npm run dev`, test via Swagger UI, verify proper error codes

- [ ] 15. **Create controller handler: updateCompanyHandler()**
       Extract companyId from params and body from request, call companyService.updateCompany() with adminId, handle errors (not found→404, validation→400), return 200 with successResponse.
       Files: `src/module/admin/company/company.controller.js`
       Verify: Run `npm run dev`, test updates via Swagger UI, verify 404 for non-existent IDs

- [ ] 16. **Create controller handler: changeCompanyStatusHandler()**
       Extract companyId and status from request, call companyService.changeCompanyStatus() with adminId, handle errors (invalid transition→400, not found→404), return 200 with successResponse.
       Files: `src/module/admin/company/company.controller.js`
       Verify: Run `npm run dev`, test status transitions via Swagger UI

- [ ] 17. **Create controller handler: getCompanyUsersHandler()**
       Extract companyId from params and query params, call companyService.getCompanyUsers(), handle errors (not found→404, validation→400), return 200 with successResponse.
       Files: `src/module/admin/company/company.controller.js`
       Verify: Run `npm run dev`, test via Swagger UI with various pagination params

- [ ] 18. **Create controller handler: getCompanyProjectsHandler()**
       Extract companyId from params and query params, call companyService.getCompanyProjects(), handle errors (not found→404, validation→400), return 200 with successResponse.
       Files: `src/module/admin/company/company.controller.js`
       Verify: Run `npm run dev`, test via Swagger UI with various pagination params

- [ ] 19. **Create controller handler: getCompanyActivityHandler()**
       Extract companyId from params and query params, call companyService.getCompanyActivity(), handle errors (not found→404, validation→400), return 200 with successResponse.
       Files: `src/module/admin/company/company.controller.js`
       Verify: Run `npm run dev`, test via Swagger UI, verify activity log format

- [ ] 20. **Add POST /admin/companies route with OpenAPI schema**
       Define route with preHandler: [fastify.requireAdmin], OpenAPI schema for request body (name, legalName, email, phone, website, address fields), response schemas (201 success, 400 validation, 401 unauthorized, 409 conflict, 500 error), link to createCompanyHandler.
       Files: `src/module/admin/company/company.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test endpoint

- [ ] 21. **Add PATCH /admin/companies/:id route with OpenAPI schema**
       Define route with preHandler: [fastify.requireAdmin], OpenAPI schema for params (companyId UUID) and body (all fields optional except id), response schemas (200 success, 400 validation, 401 unauthorized, 404 not found, 500 error), link to updateCompanyHandler.
       Files: `src/module/admin/company/company.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test endpoint

- [ ] 22. **Add PATCH /admin/companies/:id/status route with OpenAPI schema**
       Define route with preHandler: [fastify.requireAdmin], OpenAPI schema for params (companyId UUID) and body (status enum: PENDING/ACTIVE/SUSPENDED/ARCHIVED), response schemas (200 success, 400 invalid transition, 401 unauthorized, 404 not found, 500 error), link to changeCompanyStatusHandler.
       Files: `src/module/admin/company/company.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test status changes

- [ ] 23. **Add GET /admin/companies/:id/users route with OpenAPI schema**
       Define route with preHandler: [fastify.requireAdmin], OpenAPI schema for params (companyId UUID) and query (page, limit), response schemas (200 success with users array and pagination, 400 validation, 401 unauthorized, 404 not found, 500 error), link to getCompanyUsersHandler.
       Files: `src/module/admin/company/company.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test with pagination

- [ ] 24. **Add GET /admin/companies/:id/projects route with OpenAPI schema**
       Define route with preHandler: [fastify.requireAdmin], OpenAPI schema for params (companyId UUID) and query (page, limit), response schemas (200 success with projects array and pagination, 400 validation, 401 unauthorized, 404 not found, 500 error), link to getCompanyProjectsHandler.
       Files: `src/module/admin/company/company.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test with pagination

- [ ] 25. **Add GET /admin/companies/:id/activity route with OpenAPI schema**
       Define route with preHandler: [fastify.requireAdmin], OpenAPI schema for params (companyId UUID) and query (page, limit), response schemas (200 success with activity logs array and pagination, 400 validation, 401 unauthorized, 404 not found, 500 error), link to getCompanyActivityHandler.
       Files: `src/module/admin/company/company.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test activity log retrieval

- [ ] 26. **Integration testing via Swagger UI**
       Test complete workflow: create company (SA-001), verify in database, update company details (SA-002), change status from PENDING→ACTIVE (SA-003), list users (SA-004), list projects (SA-005), view activity log (SA-006), verify all audit logs captured correctly.
       Files: N/A (manual testing)
       Verify: All 6 endpoints work correctly, audit logs capture all changes with admin info, pagination works, error handling returns correct status codes, Swagger documentation is complete

---

## Key Implementation Notes

**Slug Generation Logic:**
```javascript
const slug = name
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9\s-]/g, '')
  .replace(/\s+/g, '-')
  .replace(/-+/g, '-');
```

**Status Transition Rules:**
- PENDING → ACTIVE (initial activation)
- ACTIVE → SUSPENDED (temporary suspension)
- SUSPENDED → ACTIVE (reactivation)
- ACTIVE → ARCHIVED (soft deletion)
- Any status → CANCELLED (hard cancellation)

**Audit Log Actions:**
- `COMPANY_CREATED` - Record: adminId, action, entityType='Company', entityId, newValues
- `COMPANY_UPDATED` - Record: adminId, companyId, action, entityType='Company', entityId, oldValues, newValues
- `COMPANY_STATUS_CHANGED` - Record: adminId, companyId, action, entityType='Company', entityId, oldValues={status}, newValues={status}

**Error Handling:**
- 400 - Validation errors, invalid status transitions
- 401 - Missing/invalid admin token
- 404 - Company not found
- 409 - Duplicate email or slug
- 500 - Internal server errors

**Pagination Defaults:**
- Default page: 1
- Default limit: 10
- Max limit: 100
- Response includes: `{ page, limit, total, totalPages }`

---

## Dependencies

All dependencies are already installed:
- `@prisma/client` - Database ORM
- `zod` - Validation schemas
- `fastify` - Web framework
- `@fastify/swagger` - OpenAPI documentation

No additional packages required.
