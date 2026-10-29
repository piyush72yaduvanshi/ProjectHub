# Implementation Plan: Platform Admin Management (SA-007 to SA-013)

## Overview
This plan implements 7 platform admin management endpoints following the existing architecture pattern: Request → Route (OpenAPI) → Controller (HTTP) → Service (Business Logic) → Repository (Prisma) → Database. All endpoints follow role-based authorization with SUPER_ADMIN requirements for sensitive operations.

## Exploration Summary

**Project Type:** Node.js/Fastify REST API with Prisma ORM (PostgreSQL)  
**Language:** JavaScript (ES6 modules)  
**Build System:** npm  
**Test Framework:** No test framework currently configured  
**Build Command:** `npm run dev` (development with Node --watch flag)  
**Test Command:** Manual testing via Swagger UI at `http://localhost:PORT/docs`  
**Verification Instructions:** After each step, run `npm run dev`, test endpoints via Swagger UI, verify database state with Prisma Studio (`npm run prisma:studio`), check audit logs in `platform_audit_logs` table.

**Environment Constraints:** 
- No test suite exists; verification is manual via Swagger UI and database inspection
- Development server runs with --watch, auto-reloads on file changes
- PostgreSQL database must be running
- Admin authentication requires valid JWT token from login endpoint

**Contribution Requirements:**
- Follow existing controller → service → repository pattern
- Use Zod schemas for validation in `src/validators/admin.validator.js`
- All admin operations must create audit logs via `createAuditLog()`
- Password operations use bcrypt from `src/utils/password.js`
- JWT utilities from `src/utils/jwt.js` for token handling
- Response format: `successResponse()` and `errorResponse()` from `src/utils/response.js`
- UUID validation before Prisma queries
- OpenAPI schemas inline in route files for Swagger documentation

**Key Patterns Found:**
- Admin auth middleware: `requireAdmin` in `src/middleware/requireAdmin.js` (verifies JWT, checks isActive)
- Role checking: No dedicated `requireSuperAdmin` middleware exists yet - will need to create it
- Password hashing: `hashPassword()` and `comparePassword()` from `src/utils/password.js` (bcrypt, 10 rounds)
- Session management: PlatformAdminSession with refreshTokenHash (SHA-256), revokedAt pattern
- Audit logging: `createAuditLog()` with action, entityType, entityId, oldValues, newValues, ipAddress, userAgent
- Error handling: Custom error objects with `statusCode` and `code` properties
- Pagination: page, limit, total, totalPages pattern (max limit: 100, default: 10)

**Relevant Files:**
- `prisma/schema.prisma` - PlatformAdmin model (id, name, email, passwordHash, role, isActive, lastLoginAt, createdAt, updatedAt)
- `prisma/schema.prisma` - PlatformAdminSession model (id, adminId, refreshTokenHash, ipAddress, userAgent, expiresAt, revokedAt, createdAt, updatedAt)
- `prisma/schema.prisma` - PlatformAdminRole enum (SUPER_ADMIN, SUPPORT_ADMIN, BILLING_ADMIN, OPERATIONS_ADMIN)
- `src/module/admin/auth/auth.controller.js` - Existing auth handlers (login, refresh, logout, profile)
- `src/module/admin/auth/auth.service.js` - Auth business logic with password verification
- `src/module/admin/auth/auth.repository.js` - Prisma queries (findAdminByEmail, findAdminById, createAdminSession, revokeAdminSession, createAuditLog)
- `src/module/admin/auth/auth.routes.js` - Auth route definitions with OpenAPI schemas
- `src/middleware/requireAdmin.js` - JWT verification middleware
- `src/validators/admin.validator.js` - Zod schemas for validation
- `src/utils/password.js` - bcrypt utilities (hashPassword, comparePassword)
- `src/utils/jwt.js` - JWT utilities (signAdminAccessToken, verifyAdminAccessToken, hashRefreshToken)
- `src/utils/response.js` - Response helpers (successResponse, errorResponse)

**Directory Structure:**
```
src/
├── config/         # Database, env, minio, redis configs
├── middleware/     # requireAdmin.js, errorHandler.js
├── module/
│   └── admin/
│       ├── auth/       # Existing: auth.controller.js, auth.service.js, auth.repository.js, auth.routes.js
│       ├── company/    # Existing: company management module
│       ├── dashboard/  # Existing: dashboard module
│       └── admins/     # NEW: Create this for admin management
├── plugins/        # Fastify plugins (swagger, cors, helmet, auth)
├── routes/         # Health routes
├── utils/          # password.js, jwt.js, response.js
└── validators/     # admin.validator.js
```

---

## Implementation Plan

### Phase 1: Infrastructure Setup (Middleware & Validators)

- [ ] 1. **Create requireSuperAdmin middleware**
      Build middleware that verifies admin role is SUPER_ADMIN, reuse requireAdmin middleware first (fastify preHandler chain pattern), return 403 with code 'FORBIDDEN' if role check fails, attach admin to request.admin.
      Files: `src/middleware/requireSuperAdmin.js`
      Verify: Import in Node REPL, test with mock request objects having different roles, confirm SUPER_ADMIN passes and others get 403

- [ ] 2. **Add admin management Zod validation schemas to admin.validator.js**
      Create schemas: `createAdminSchema` (name, email, password min 8 chars, role enum), `updateAdminSchema` (name, email optional), `updateAdminStatusSchema` (isActive boolean), `updateAdminRoleSchema` (role enum), `changeAdminPasswordSchema` (oldPassword, newPassword min 8 chars, confirmPassword with refinement to match newPassword), `sessionIdSchema` (validate UUID format).
      Files: `src/validators/admin.validator.js`
      Verify: Import in Node REPL and test `.parse()` with valid/invalid data, verify refinement logic for password confirmation match

- [ ] 3. **Add list admins query validation schema**
      Create `listAdminsQuerySchema` with pagination (page, limit), role filter (optional PlatformAdminRole enum), search (optional string), status filter (isActive optional boolean), sortBy (createdAt, name, email, role), sortOrder (asc, desc).
      Files: `src/validators/admin.validator.js`
      Verify: Import in Node REPL, test parse with various query param combinations

### Phase 2: Repository Layer (Prisma Queries)

- [ ] 4. **Create admins.repository.js with findAllAdmins()**
      Add Prisma query to fetch admins with pagination, search (name/email ILIKE), role filter, isActive filter, sorting (allowlist: createdAt, name, email, role), exclude passwordHash from select, return admins array and total count.
      Files: `src/module/admin/admins/admins.repository.js`
      Verify: Run `npm run dev`, call function directly in Node REPL with test parameters, check returned structure and SQL logs

- [ ] 5. **Add createAdmin() to admins.repository.js**
      Add Prisma query to create new PlatformAdmin with email uniqueness check, accept name, email, passwordHash, role, default isActive to true, return created admin (exclude passwordHash), handle P2002 unique constraint error.
      Files: `src/module/admin/admins/admins.repository.js`
      Verify: Run `npm run dev`, test duplicate email handling, verify admin appears in Prisma Studio

- [ ] 6. **Add updateAdminById() to admins.repository.js**
      Add Prisma query to update admin fields (name, email only, not role/status/password), validate UUID, exclude passwordHash from return, handle P2002 for email uniqueness, throw error if admin not found.
      Files: `src/module/admin/admins/admins.repository.js`
      Verify: Run `npm run dev`, test updates via Node REPL, check Prisma Studio for changes

- [ ] 7. **Add updateAdminStatus() to admins.repository.js**
      Add Prisma query to update only isActive field, validate UUID, return admin with old and new status for audit logging, exclude passwordHash.
      Files: `src/module/admin/admins/admins.repository.js`
      Verify: Run `npm run dev`, toggle status via Node REPL, verify in Prisma Studio

- [ ] 8. **Add updateAdminRole() to admins.repository.js**
      Add Prisma query to update only role field, validate UUID, validate role against PlatformAdminRole enum, return admin with old and new role for audit logging, exclude passwordHash.
      Files: `src/module/admin/admins/admins.repository.js`
      Verify: Run `npm run dev`, change roles via Node REPL, verify in Prisma Studio

- [ ] 9. **Add updateAdminPassword() to auth.repository.js**
      Add Prisma query to update passwordHash field by adminId, validate UUID, return admin id and updatedAt timestamp, exclude passwordHash from return.
      Files: `src/module/admin/auth/auth.repository.js`
      Verify: Run `npm run dev`, update password via Node REPL, test login with new password via Swagger UI

- [ ] 10. **Add findAdminSessions() to auth.repository.js**
       Add Prisma query to fetch all sessions for adminId (both active and revoked), include ipAddress, userAgent, expiresAt, revokedAt, createdAt, order by createdAt desc, exclude refreshTokenHash.
       Files: `src/module/admin/auth/auth.repository.js`
       Verify: Run `npm run dev`, fetch sessions via Node REPL, verify includes all session details

- [ ] 11. **Add revokeSessionById() to auth.repository.js**
       Add Prisma query to revoke specific session by sessionId, validate UUID, set revokedAt to current timestamp, return session id and revokedAt, verify session belongs to admin for security.
       Files: `src/module/admin/auth/auth.repository.js`
       Verify: Run `npm run dev`, revoke session via Node REPL, verify revokedAt set in Prisma Studio

- [ ] 12. **Add revokeAllAdminSessions() to auth.repository.js**
       Add Prisma query to revoke all active sessions for adminId (where revokedAt is null), use updateMany, set revokedAt to current timestamp, return count of revoked sessions.
       Files: `src/module/admin/auth/auth.repository.js`
       Verify: Run `npm run dev`, create multiple sessions, revoke all via Node REPL, verify count matches in Prisma Studio

### Phase 3: Service Layer (Business Logic)

- [ ] 13. **Create admins.service.js with listAdmins()**
       Validate query params with listAdminsQuerySchema, parse and sanitize pagination (page ≥1, limit 1-100), validate sortBy against allowlist (createdAt, name, email, role), call repository findAllAdmins(), return admins array with pagination metadata.
       Files: `src/module/admin/admins/admins.service.js`
       Verify: Run `npm run dev`, test via Node REPL with various filters, verify pagination math

- [ ] 14. **Add createAdmin() to admins.service.js**
       Validate with createAdminSchema, check role is valid PlatformAdminRole, hash password with bcrypt (use hashPassword util, 10 rounds), call repository createAdmin(), create audit log with action='ADMIN_CREATED' (record adminId of creator, new admin details in newValues), return created admin without passwordHash.
       Files: `src/module/admin/admins/admins.service.js`
       Verify: Run `npm run dev`, test via Node REPL, verify audit log in database, test login with created admin

- [ ] 15. **Add updateAdmin() to admins.service.js**
       Validate adminId UUID format, validate with updateAdminSchema, fetch existing admin to ensure exists, prevent self-email change if updating own account (security check), call repository updateAdminById(), create audit log with action='ADMIN_UPDATED' (oldValues and newValues), return updated admin.
       Files: `src/module/admin/admins/admins.service.js`
       Verify: Run `npm run dev`, test updates via Node REPL, verify audit log records old/new values

- [ ] 16. **Add updateAdminStatus() to admins.service.js**
       Validate adminId UUID format, validate with updateAdminStatusSchema, prevent self-deactivation (check if adminId matches requester's id), fetch existing admin, call repository updateAdminStatus(), if deactivating admin revoke all their sessions via revokeAllAdminSessions(), create audit log with action='ADMIN_STATUS_CHANGED', return updated admin.
       Files: `src/module/admin/admins/admins.service.js`
       Verify: Run `npm run dev`, test status changes via Node REPL, verify sessions revoked when deactivated, verify audit log

- [ ] 17. **Add updateAdminRole() to admins.service.js**
       Validate adminId UUID format, validate with updateAdminRoleSchema, prevent self-role change (security check), fetch existing admin, validate role transition (cannot demote last SUPER_ADMIN - query count of active SUPER_ADMINs), call repository updateAdminRole(), create audit log with action='ADMIN_ROLE_CHANGED', return updated admin.
       Files: `src/module/admin/admins/admins.service.js`
       Verify: Run `npm run dev`, test role changes via Node REPL, verify last SUPER_ADMIN protection, verify audit log

- [ ] 18. **Add changePassword() to auth.service.js**
       Validate with changeAdminPasswordSchema, fetch current admin with passwordHash via findAdminByEmail(), verify oldPassword matches current hash using comparePassword(), hash newPassword with bcrypt (10 rounds), call repository updateAdminPassword(), revoke all existing sessions via revokeAllAdminSessions() (force re-login), create audit log with action='ADMIN_PASSWORD_CHANGED', return success message.
       Files: `src/module/admin/auth/auth.service.js`
       Verify: Run `npm run dev`, change password via Node REPL, verify old password rejected if wrong, verify all sessions revoked, test login with new password

- [ ] 19. **Add getAdminSessions() to auth.service.js**
       Validate adminId UUID format, verify requesting admin is either viewing own sessions OR is SUPER_ADMIN (authorization check), call repository findAdminSessions(), format response with session details (id, ipAddress, userAgent, expiresAt, revokedAt, createdAt, isActive computed field), return sessions array.
       Files: `src/module/admin/auth/auth.service.js`
       Verify: Run `npm run dev`, test via Node REPL with different admin roles, verify authorization logic

- [ ] 20. **Add revokeAdminSession() to auth.service.js**
       Validate adminId and sessionId UUID formats, verify requesting admin is either revoking own session OR is SUPER_ADMIN, fetch session to verify ownership, call repository revokeSessionById(), create audit log with action='ADMIN_SESSION_REVOKED', return success message.
       Files: `src/module/admin/auth/auth.service.js`
       Verify: Run `npm run dev`, test session revocation via Node REPL, verify authorization logic, verify audit log

### Phase 4: Controller Layer (HTTP Handlers)

- [ ] 21. **Create admins.controller.js with listAdminsHandler()**
       Extract query params from request, call adminsService.listAdmins(), handle errors (validation→400), return 200 with successResponse containing admins array and pagination.
       Files: `src/module/admin/admins/admins.controller.js`
       Verify: Run `npm run dev`, test via Swagger UI with various query params

- [ ] 22. **Add createAdminHandler() to admins.controller.js**
       Extract request body, get creator adminId from req.admin.id, extract context (ipAddress from req.ip, userAgent from req.headers), call adminsService.createAdmin(), handle errors (validation→400, duplicate email→409), return 201 with successResponse.
       Files: `src/module/admin/admins/admins.controller.js`
       Verify: Run `npm run dev`, test via Swagger UI, verify duplicate email handling

- [ ] 23. **Add updateAdminHandler() to admins.controller.js**
       Extract adminId from params and body from request, get requester adminId from req.admin.id, extract context, call adminsService.updateAdmin(), handle errors (validation→400, not found→404, self-email change→403), return 200 with successResponse.
       Files: `src/module/admin/admins/admins.controller.js`
       Verify: Run `npm run dev`, test via Swagger UI, verify error handling

- [ ] 24. **Add updateAdminStatusHandler() to admins.controller.js**
       Extract adminId from params and isActive from body, get requester adminId from req.admin.id, extract context, call adminsService.updateAdminStatus(), handle errors (validation→400, not found→404, self-deactivation→403), return 200 with successResponse.
       Files: `src/module/admin/admins/admins.controller.js`
       Verify: Run `npm run dev`, test via Swagger UI, verify self-deactivation prevention

- [ ] 25. **Add updateAdminRoleHandler() to admins.controller.js**
       Extract adminId from params and role from body, get requester adminId from req.admin.id, extract context, call adminsService.updateAdminRole(), handle errors (validation→400, not found→404, self-role change→403, last SUPER_ADMIN→400), return 200 with successResponse.
       Files: `src/module/admin/admins/admins.controller.js`
       Verify: Run `npm run dev`, test via Swagger UI, verify last SUPER_ADMIN protection

- [ ] 26. **Add changePasswordHandler() to auth.controller.js**
       Extract request body, get adminId from req.admin.id, extract context, call authService.changePassword(), handle errors (validation→400, wrong old password→401), return 200 with successResponse and message to re-login.
       Files: `src/module/admin/auth/auth.controller.js`
       Verify: Run `npm run dev`, test via Swagger UI, verify forced re-login after password change

- [ ] 27. **Add getAdminSessionsHandler() to auth.controller.js**
       Extract adminId from params, get requester from req.admin, call authService.getAdminSessions(), handle errors (validation→400, unauthorized→403, not found→404), return 200 with successResponse containing sessions array.
       Files: `src/module/admin/auth/auth.controller.js`
       Verify: Run `npm run dev`, test via Swagger UI with different admin roles

- [ ] 28. **Add revokeAdminSessionHandler() to auth.controller.js**
       Extract adminId and sessionId from params, get requester from req.admin, extract context, call authService.revokeAdminSession(), handle errors (validation→400, unauthorized→403, not found→404), return 200 with successResponse.
       Files: `src/module/admin/auth/auth.controller.js`
       Verify: Run `npm run dev`, test via Swagger UI, verify session revocation

### Phase 5: Route Layer (OpenAPI Definitions)

- [ ] 29. **Create admins.routes.js with GET /admin/admins route**
       Define route with preHandler: [requireSuperAdmin] chain, OpenAPI schema for query (page, limit, role, search, status, sortBy, sortOrder), response schemas (200 with admins array and pagination, 400 validation, 401 unauthorized, 403 forbidden, 500 error), tags: ['Platform Admin Management'], link to listAdminsHandler.
       Files: `src/module/admin/admins/admins.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema and security requirements

- [ ] 30. **Add POST /admin/admins route to admins.routes.js**
       Define route with preHandler: [requireSuperAdmin], OpenAPI schema for body (name, email, password, role), response schemas (201 created, 400 validation, 401 unauthorized, 403 forbidden, 409 duplicate, 500 error), tags: ['Platform Admin Management'], link to createAdminHandler.
       Files: `src/module/admin/admins/admins.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test admin creation

- [ ] 31. **Add PATCH /admin/admins/:id route to admins.routes.js**
       Define route with preHandler: [requireSuperAdmin], OpenAPI schema for params (id UUID) and body (name, email optional), response schemas (200 success, 400 validation, 401 unauthorized, 403 forbidden self-change, 404 not found, 500 error), tags: ['Platform Admin Management'], link to updateAdminHandler.
       Files: `src/module/admin/admins/admins.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test updates

- [ ] 32. **Add PATCH /admin/admins/:id/status route to admins.routes.js**
       Define route with preHandler: [requireSuperAdmin], OpenAPI schema for params (id UUID) and body (isActive boolean), response schemas (200 success, 400 validation, 401 unauthorized, 403 forbidden self-deactivation, 404 not found, 500 error), tags: ['Platform Admin Management'], link to updateAdminStatusHandler.
       Files: `src/module/admin/admins/admins.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test status changes

- [ ] 33. **Add PATCH /admin/admins/:id/role route to admins.routes.js**
       Define route with preHandler: [requireSuperAdmin], OpenAPI schema for params (id UUID) and body (role enum: SUPER_ADMIN, SUPPORT_ADMIN, BILLING_ADMIN, OPERATIONS_ADMIN), response schemas (200 success, 400 validation or last SUPER_ADMIN, 401 unauthorized, 403 forbidden self-change, 404 not found, 500 error), tags: ['Platform Admin Management'], link to updateAdminRoleHandler.
       Files: `src/module/admin/admins/admins.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test role changes

- [ ] 34. **Add PATCH /admin/auth/change-password route to auth.routes.js**
       Define route with preHandler: [requireAdmin] (any authenticated admin), OpenAPI schema for body (oldPassword, newPassword, confirmPassword), response schemas (200 success with re-login message, 400 validation or password mismatch, 401 wrong old password, 500 error), tags: ['Admin Authentication'], link to changePasswordHandler.
       Files: `src/module/admin/auth/auth.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test password change flow

- [ ] 35. **Add GET /admin/admins/:id/sessions route to auth.routes.js**
       Define route with preHandler: [requireAdmin] (authorization in service layer), OpenAPI schema for params (id UUID), response schemas (200 with sessions array showing id, ipAddress, userAgent, expiresAt, revokedAt, createdAt, isActive, 400 validation, 401 unauthorized, 403 forbidden, 404 not found, 500 error), tags: ['Platform Admin Management'], link to getAdminSessionsHandler.
       Files: `src/module/admin/auth/auth.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test session listing

- [ ] 36. **Add DELETE /admin/admins/:id/sessions/:sessionId route to auth.routes.js**
       Define route with preHandler: [requireAdmin] (authorization in service layer), OpenAPI schema for params (id UUID, sessionId UUID), response schemas (200 success, 400 validation, 401 unauthorized, 403 forbidden, 404 not found, 500 error), tags: ['Platform Admin Management'], link to revokeAdminSessionHandler.
       Files: `src/module/admin/admins/admins.routes.js`
       Verify: Run `npm run dev`, check Swagger UI shows correct schema, test session revocation

### Phase 6: Route Registration

- [ ] 37. **Register admins routes in server.js**
       Import adminAdminsRoutes from `src/module/admin/admins/admins.routes.js`, register with fastify using prefix '/api/v1/admin/admins', place after existing admin routes registration.
       Files: `src/server.js`
       Verify: Run `npm run dev`, check server logs for route registration, verify Swagger UI shows all admin management endpoints

### Phase 7: Integration Testing

- [ ] 38. **Test complete admin management workflow**
       Login as SUPER_ADMIN (SA-007), list admins with filters, create new SUPPORT_ADMIN (SA-008), verify email/password, edit admin name (SA-009), activate/deactivate admin (SA-010), change role to OPERATIONS_ADMIN (SA-011), verify last SUPER_ADMIN protection, change own password (SA-012), view admin sessions (SA-013), revoke specific session (SA-013), verify all audit logs captured correctly with proper actor/action/entity details.
       Files: N/A (manual testing via Swagger UI)
       Verify: All 7 endpoints work correctly, role-based authorization prevents non-SUPER_ADMIN access to management endpoints, self-protection rules work (no self-deactivate, no self-role-change, no demote last SUPER_ADMIN), password change forces re-login, session revocation works, audit logs complete, OpenAPI docs accurate

---

## Key Implementation Details

### Role-Based Authorization Pattern
```javascript
// requireSuperAdmin middleware (to be created)
export const requireSuperAdmin = async (request, reply) => {
  // First run requireAdmin to authenticate
  await requireAdmin(request, reply);
  
  // Then check role
  if (request.admin.role !== 'SUPER_ADMIN') {
    return reply.code(403).send({
      success: false,
      code: 'FORBIDDEN',
      message: 'This action requires SUPER_ADMIN role',
    });
  }
};

// Fastify preHandler chain pattern
fastify.post('/admin/admins', {
  preHandler: [requireAdmin, checkSuperAdmin],
  // OR using onRequest:
  onRequest: requireSuperAdmin,
}, handler);
```

### Security Rules
1. **Self-Protection:**
   - Admins cannot deactivate themselves
   - Admins cannot change their own role
   - Admins cannot change their own email (prevents lockout)

2. **Last SUPER_ADMIN Protection:**
   - System must have at least 1 active SUPER_ADMIN
   - Cannot demote or deactivate last SUPER_ADMIN
   - Query: `SELECT COUNT(*) FROM platform_admins WHERE role='SUPER_ADMIN' AND isActive=true`

3. **Session Revocation Rules:**
   - Password change → revoke ALL sessions (force re-login)
   - Deactivate admin → revoke ALL sessions
   - Individual session revocation → only that session
   - SUPER_ADMIN can revoke any admin's sessions
   - Regular admins can only revoke own sessions

4. **Authorization Matrix:**
   | Endpoint | Required Role | Additional Rules |
   |----------|--------------|------------------|
   | SA-007: List admins | SUPER_ADMIN | - |
   | SA-008: Create admin | SUPER_ADMIN | - |
   | SA-009: Edit admin | SUPER_ADMIN | Cannot change own email |
   | SA-010: Status change | SUPER_ADMIN | Cannot deactivate self |
   | SA-011: Role change | SUPER_ADMIN | Cannot change own role, cannot demote last SUPER_ADMIN |
   | SA-012: Change password | Any authenticated admin | Must provide correct old password |
   | SA-013: View sessions | Any authenticated admin | Can view own OR SUPER_ADMIN views any |
   | SA-013: Revoke session | Any authenticated admin | Can revoke own OR SUPER_ADMIN revokes any |

### Password Change Flow
```javascript
// SA-012: Change password
1. Validate request body (oldPassword, newPassword, confirmPassword)
2. Verify oldPassword matches current hash
3. Hash newPassword with bcrypt (10 rounds)
4. Update passwordHash in database
5. Revoke ALL existing sessions (force re-login for security)
6. Create audit log
7. Return success with message: "Password changed successfully. Please login again."
```

### Session Management Data Model
```javascript
// GET /admin/admins/:id/sessions response
{
  success: true,
  message: "Sessions retrieved successfully",
  data: {
    sessions: [
      {
        id: "uuid",
        ipAddress: "192.168.1.1",
        userAgent: "Mozilla/5.0...",
        expiresAt: "2024-02-01T00:00:00Z",
        revokedAt: null,
        createdAt: "2024-01-01T00:00:00Z",
        isActive: true  // Computed: revokedAt is null AND expiresAt > now
      }
    ]
  }
}
```

### Audit Log Actions
- `ADMIN_CREATED` - Record: creator adminId, newValues (name, email, role)
- `ADMIN_UPDATED` - Record: adminId, oldValues, newValues (name, email)
- `ADMIN_STATUS_CHANGED` - Record: adminId, oldValues {isActive}, newValues {isActive}
- `ADMIN_ROLE_CHANGED` - Record: adminId, oldValues {role}, newValues {role}
- `ADMIN_PASSWORD_CHANGED` - Record: adminId (no password values in log)
- `ADMIN_SESSION_REVOKED` - Record: adminId, entityId (sessionId)

### Error Codes
- 400 - VALIDATION_ERROR, INVALID_UUID, INVALID_ROLE, INVALID_STATUS_TRANSITION, PASSWORD_MISMATCH, LAST_SUPER_ADMIN_PROTECTION
- 401 - UNAUTHORIZED, INVALID_TOKEN, INVALID_CREDENTIALS (wrong old password)
- 403 - FORBIDDEN (non-SUPER_ADMIN accessing management endpoints), ACCOUNT_DEACTIVATED, SELF_DEACTIVATION_FORBIDDEN, SELF_ROLE_CHANGE_FORBIDDEN
- 404 - ADMIN_NOT_FOUND, SESSION_NOT_FOUND
- 409 - DUPLICATE_EMAIL
- 500 - INTERNAL_ERROR

### Pagination Defaults
- Default page: 1
- Default limit: 10
- Max limit: 100
- Sort allowlist: ['createdAt', 'name', 'email', 'role']
- Default sort: createdAt DESC

---

## Dependencies

All dependencies already installed:
- `@prisma/client` - Database ORM
- `zod` - Validation schemas
- `bcryptjs` - Password hashing
- `jsonwebtoken` - JWT tokens
- `fastify` - Web framework
- `@fastify/swagger` - OpenAPI documentation

No additional packages required.

---

## Testing Checklist

After implementation, verify via Swagger UI:

**SA-007: GET /admin/admins**
- [ ] List all admins (SUPER_ADMIN authenticated)
- [ ] Filter by role (SUPPORT_ADMIN, OPERATIONS_ADMIN, etc.)
- [ ] Search by name/email
- [ ] Filter by status (isActive true/false)
- [ ] Pagination works (page, limit)
- [ ] Sorting works (sortBy, sortOrder)
- [ ] Non-SUPER_ADMIN gets 403

**SA-008: POST /admin/admins**
- [ ] Create admin with valid data
- [ ] Duplicate email returns 409
- [ ] Invalid role returns 400
- [ ] Weak password returns 400
- [ ] Can login with created admin
- [ ] Audit log recorded
- [ ] Non-SUPER_ADMIN gets 403

**SA-009: PATCH /admin/admins/:id**
- [ ] Update admin name
- [ ] Update admin email (unique)
- [ ] Cannot update own email
- [ ] Invalid UUID returns 400
- [ ] Non-existent admin returns 404
- [ ] Audit log records old/new values
- [ ] Non-SUPER_ADMIN gets 403

**SA-010: PATCH /admin/admins/:id/status**
- [ ] Activate admin
- [ ] Deactivate admin (sessions revoked)
- [ ] Cannot deactivate self
- [ ] Deactivated admin cannot login
- [ ] Audit log recorded
- [ ] Non-SUPER_ADMIN gets 403

**SA-011: PATCH /admin/admins/:id/role**
- [ ] Change role to OPERATIONS_ADMIN
- [ ] Change role to BILLING_ADMIN
- [ ] Cannot change own role
- [ ] Cannot demote last SUPER_ADMIN
- [ ] Invalid role returns 400
- [ ] Audit log recorded
- [ ] Non-SUPER_ADMIN gets 403

**SA-012: PATCH /admin/auth/change-password**
- [ ] Change password with correct old password
- [ ] Wrong old password returns 401
- [ ] Password confirmation mismatch returns 400
- [ ] All sessions revoked after change
- [ ] Must re-login with new password
- [ ] Old password no longer works
- [ ] Audit log recorded
- [ ] Any authenticated admin can access

**SA-013: GET /admin/admins/:id/sessions**
- [ ] View own sessions (any admin)
- [ ] SUPER_ADMIN can view any admin's sessions
- [ ] Regular admin cannot view other's sessions (403)
- [ ] Shows active and revoked sessions
- [ ] isActive computed correctly
- [ ] Sessions sorted by createdAt DESC

**SA-013: DELETE /admin/admins/:id/sessions/:sessionId**
- [ ] Revoke own session (any admin)
- [ ] SUPER_ADMIN can revoke any session
- [ ] Regular admin cannot revoke other's session (403)
- [ ] Revoked session cannot refresh token
- [ ] Audit log recorded
- [ ] Invalid sessionId returns 404

---

## File Creation Summary

**New Files (9):**
1. `src/middleware/requireSuperAdmin.js` - Role-based authorization middleware
2. `src/module/admin/admins/admins.repository.js` - Admin CRUD Prisma queries
3. `src/module/admin/admins/admins.service.js` - Admin management business logic
4. `src/module/admin/admins/admins.controller.js` - Admin management HTTP handlers
5. `src/module/admin/admins/admins.routes.js` - Admin management OpenAPI routes

**Modified Files (5):**
6. `src/validators/admin.validator.js` - Add 6 new Zod schemas
7. `src/module/admin/auth/auth.repository.js` - Add 4 new repository functions
8. `src/module/admin/auth/auth.service.js` - Add 3 new service functions
9. `src/module/admin/auth/auth.controller.js` - Add 3 new controller handlers
10. `src/module/admin/auth/auth.routes.js` - Add 3 new routes
11. `src/server.js` - Register admins routes

**Total Implementation Items:** 38 steps across 11 files
