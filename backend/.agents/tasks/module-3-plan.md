# Implementation Plan: Module 3 - Tenant User Management

## Context
This plan implements 6 admin endpoints for managing tenant users (SA-014 to SA-019). The implementation follows the established pattern in the codebase:
- **Pattern reference**: `src/module/admin/company/` module
- **Framework**: Fastify with Prisma ORM
- **Architecture**: Routes → Controller → Service → Repository
- **Authentication**: `fastify.requireAdmin` middleware (Platform Admin scope)
- **Validation**: Zod schemas in `validators/admin.validator.js`
- **Audit**: Log to `AuditLog` table (tenant scope) via tenant audit helper
- **Response Format**: `successResponse(data, message)` and `errorResponse(code, message)`

## Design Decisions
1. **Module location**: Create new `src/module/admin/users/` directory to separate tenant user management from company management
2. **Tenant isolation**: All queries MUST filter by `companyId` to prevent cross-tenant data leakage
3. **Password reset**: Generate secure reset token, store hash in database, return plain token in response (never store plain tokens)
4. **Session management**: Use existing `UserSession` model with `revokedAt` field
5. **Activity logs**: Query `AuditLog` table filtered by `companyId` and `actorUserId` for user-specific actions
6. **Audit events**: USER_STATUS_CHANGED, PASSWORD_RESET_FORCED, USER_SESSION_REVOKED (action field in AuditLog)

---

## Implementation Steps

- [ ] 1. Create Zod validation schemas for tenant user endpoints in `src/validators/admin.validator.js`.
      Add schemas: `listUsersQuerySchema` (page, limit, companyId, role, status filters), `updateUserStatusSchema` (status enum), `getUserActivityQuerySchema` (page, limit, actionType filter).
      Files: `src/validators/admin.validator.js`
      Verify: Run `npm run dev` and confirm no syntax errors in server startup logs.

- [ ] 2. Create user repository with database query functions in `src/module/admin/users/users.repository.js`.
      Implement functions: `getUsersByCompany({ companyId, page, limit, role, status, search })`, `getUserById(userId, companyId)`, `updateUserStatus(userId, companyId, status)`, `getUserSessions(userId, companyId)`, `revokeUserSession(sessionId, userId, companyId)`, `revokeAllUserSessions(userId, companyId)`, `getUserActivityLogs(userId, companyId, { page, limit, actionType })`. All queries MUST include companyId filter for tenant isolation.
      Files: `src/module/admin/users/users.repository.js`
      Verify: Run `npm run dev` and confirm no Prisma syntax errors in startup logs.

- [ ] 3. Create user service with business logic in `src/module/admin/users/users.service.js`.
      Implement functions: `listUsers(query)` with pagination and filters, `getUserDetails(userId, companyId)` with UUID validation, `updateUserStatus(adminId, userId, companyId, status, context)` with audit log creation (action: USER_STATUS_CHANGED), `forcePasswordReset(adminId, userId, companyId, context)` generating secure reset token and audit log (action: PASSWORD_RESET_FORCED), `getUserSessions(userId, companyId)`, `revokeUserSession(adminId, userId, companyId, sessionId, context)` with audit log (action: USER_SESSION_REVOKED), `revokeAllUserSessions(adminId, userId, companyId, context)`, `getUserActivity(userId, companyId, query)`.
      Files: `src/module/admin/users/users.service.js`
      Verify: Run `npm run dev` and confirm no import or reference errors.

- [ ] 4. Create user controller with request handlers in `src/module/admin/users/users.controller.js`.
      Implement handlers: `listUsersHandler`, `getUserDetailsHandler`, `updateUserStatusHandler`, `forcePasswordResetHandler`, `getUserSessionsHandler`, `revokeUserSessionHandler`, `revokeAllUserSessionsHandler`, `getUserActivityHandler`. Each handler extracts params/query/body, calls service, handles errors (404 for not found, 400 for validation, 403 for cross-tenant access attempts), returns standardized responses with appropriate HTTP status codes.
      Files: `src/module/admin/users/users.controller.js`
      Verify: Run `npm run dev` and confirm no import errors in startup logs.

- [ ] 5. Create user routes with Fastify schema definitions in `src/module/admin/users/users.routes.js`.
      Define routes: `GET /` (SA-014: list users), `GET /:id` (SA-015: user detail), `PATCH /:id/status` (SA-016: suspend/activate), `POST /:id/reset-password` (SA-017: force reset), `GET /:id/sessions` (SA-018: list sessions), `DELETE /:id/sessions` (SA-018: revoke all), `DELETE /:id/sessions/:sessionId` (SA-018: revoke one), `GET /:id/activity` (SA-019: activity log). All routes use `preHandler: [fastify.requireAdmin]`, include complete Fastify JSON schema with tags ['Admin Users'], params, querystring, body, and response schemas (200, 400, 401, 403, 404, 500).
      Files: `src/module/admin/users/users.routes.js`
      Verify: Run `npm run dev` and confirm route registration in startup logs.

- [ ] 6. Register user routes in main server file `src/server.js`.
      Import `adminUsersRoutes` from `./module/admin/users/users.routes.js` and register with prefix `/api/v1/admin/users` after other admin routes.
      Files: `src/server.js`
      Verify: Run `npm run dev`, check startup logs for route registration, visit `http://localhost:PORT/docs` and confirm all 8 endpoints appear under "Admin Users" tag in Swagger UI.

- [ ] 7. Test SA-014 (GET /admin/users) endpoint functionality.
      Start dev server, use Swagger UI or curl to test: list all users without filters, list with companyId filter, list with status filter (ACTIVE, SUSPENDED), list with role filter, test pagination (page=2, limit=5), test search by name/email. Verify responses return correct users with proper tenant isolation, pagination metadata is accurate, 400 for invalid companyId format.
      Files: None (manual testing)
      Verify: All SA-014 test cases return correct data with HTTP 200, invalid requests return 400 with error codes.

- [ ] 8. Test SA-015 (GET /admin/users/:id) endpoint functionality.
      Test: get existing user details with valid companyId, attempt to get user from different company (should return 404), test with invalid UUID format (should return 400), test with non-existent user ID (should return 404). Verify response includes user details, roles, manager info, last login, email verification status.
      Files: None (manual testing)
      Verify: Valid requests return 200 with complete user data, cross-tenant attempts return 404, invalid formats return 400.

- [ ] 9. Test SA-016 (PATCH /admin/users/:id/status) endpoint functionality.
      Test: change user status from ACTIVE to SUSPENDED, SUSPENDED to ACTIVE, ACTIVE to DELETED (if supported), test with user from different company (should return 404), test invalid status values (should return 400). Verify audit log entry created with action USER_STATUS_CHANGED, old and new status values recorded.
      Files: None (manual testing)
      Verify: Status updates succeed with 200, audit log contains correct data, cross-tenant attempts fail with 404.

- [ ] 10. Test SA-017 (POST /admin/users/:id/reset-password) endpoint functionality.
       Test: force password reset for active user, test with suspended user (verify behavior), test with user from different company (should return 404). Verify response contains reset token (plain text), audit log created with action PASSWORD_RESET_FORCED, token hash stored in database (check PasswordResetToken table), user's `mustChangePassword` flag set to true.
       Files: None (manual testing)
       Verify: Reset succeeds with 200 and returns token, database has token hash, audit log recorded, cross-tenant attempts fail.

- [ ] 11. Test SA-018 (GET/DELETE /admin/users/:id/sessions) endpoints functionality.
       Test GET: list sessions for user, verify shows active and revoked sessions with timestamps, IP addresses, user agents. Test DELETE (revoke all): revoke all sessions for user, verify all sessions marked with `revokedAt` timestamp. Test DELETE (revoke one): revoke specific session by sessionId, verify only that session revoked, test with sessionId from different user (should return 404). Verify audit logs created with action USER_SESSION_REVOKED for each revocation.
       Files: None (manual testing)
       Verify: GET returns session list with 200, DELETE operations succeed with 200, audit logs correct, cross-tenant/cross-user attempts fail with 404.

- [ ] 12. Test SA-019 (GET /admin/users/:id/activity) endpoint functionality.
       Test: get activity logs for user with default pagination, test pagination (page=2, limit=20), filter by actionType (e.g., USER_STATUS_CHANGED), test with user from different company (should return 404). Verify response includes actor info, timestamps, old/new values, IP address, action types. Verify only shows logs where user is the subject (actorUserId) or where entityId matches user ID.
       Files: None (manual testing)
       Verify: Activity logs return with 200, pagination works, filtering accurate, cross-tenant blocked with 404.

---

## Verification Commands
- **Start dev server**: `npm run dev`
- **Access Swagger docs**: Navigate to `http://localhost:PORT/docs` (PORT from .env, typically 3000)
- **Manual API testing**: Use Swagger UI or tools like Postman/curl
- **Database inspection**: `npm run prisma:studio` to verify audit logs and data changes

## Notes
- No automated tests exist in current codebase; verification relies on manual testing via Swagger UI and direct API calls
- All endpoints require Platform Admin authentication via `requireAdmin` middleware (JWT in Authorization header)
- Tenant isolation is CRITICAL: every query must filter by companyId to prevent data leakage
- Password reset tokens: store bcrypt hash in database, return plain token once in response (never log plain token)
- Session revocation: set `revokedAt` timestamp, do not delete records (audit trail)
- Audit logs: use `AuditLog` table (tenant scope), not `PlatformAuditLog` (platform scope)
