# MODULES 6-12: Implementation Plan (SA-037 to SA-078)

**Total Features:** 42 endpoints across 7 modules  
**Project Type:** Fastify + Prisma (PostgreSQL) + Zod validation  
**Pattern:** Repository → Service → Controller → Routes (4-layer architecture)

---

## MODULE 6: Billing & Payments (SA-037 to SA-045) - 9 Endpoints

### Module Structure
```
src/module/admin/billing/
├── billing.repository.js    # Prisma queries for Invoice, Payment, BillingCustomer
├── billing.service.js        # Business logic, calculations, audit logging
├── billing.controller.js     # HTTP handlers with error handling
└── billing.routes.js         # Route definitions with Swagger schemas
```

### Implementation Steps

- [ ] **1. Create billing validators in src/validators/admin.validator.js**
  - Add Zod schemas: `listInvoicesQuerySchema`, `invoiceStatusSchema`, `listPaymentsQuerySchema`, `refundPaymentSchema`, `revenueAnalyticsQuerySchema`
  - Query params: page, limit, companyId, status, dateFrom, dateTo, sortBy, sortOrder
  - Status enums: DRAFT, OPEN, PAID, VOID, UNCOLLECTIBLE, FAILED (from Prisma InvoiceStatus)
  - Payment enums: PENDING, SUCCESS, FAILED, REFUNDED, PARTIALLY_REFUNDED (from Prisma PaymentStatus)
  - Files: src/validators/admin.validator.js
  - Verify: Run `node -e "import('./src/validators/admin.validator.js').then(() => console.log('OK'))"` - no syntax errors

- [ ] **2. Create billing.repository.js with Prisma queries**
  - `findInvoices({ page, limit, companyId, status, subscriptionId, dateFrom, dateTo, sortBy, sortOrder })` - List invoices with filters, include company, subscription, items relations
  - `findInvoiceById(invoiceId)` - Get invoice with items, payments, company, subscription
  - `updateInvoiceStatus(invoiceId, status)` - Update invoice status transactionally
  - `findPayments({ page, limit, companyId, status, invoiceId, dateFrom, dateTo })` - List payments with filters
  - `findPaymentById(paymentId)` - Get payment details with invoice, company relations
  - `createRefund(paymentId, amount, reason, metadata)` - Create refund record and update payment status
  - `getFailedPaymentsReport({ dateFrom, dateTo, companyId })` - Aggregate failed payments by company
  - `getRevenueAnalytics({ dateFrom, dateTo, groupBy })` - Sum payments by period (day/week/month)
  - `getOutstandingInvoices({ companyId, overdueOnly })` - List unpaid invoices with aging calculation
  - Files: src/module/admin/billing/billing.repository.js
  - Verify: Run `node -e "import('./src/module/admin/billing/billing.repository.js').then(() => console.log('Repository loaded'))"` - imports without error

- [ ] **3. Create billing.service.js with business logic**
  - `listInvoices(query)` - Validate query, call repository, add pagination metadata
  - `getInvoiceDetails(invoiceId)` - Validate UUID, fetch invoice, calculate totals
  - `updateInvoiceStatus(adminId, invoiceId, status, context)` - Validate status transition (DRAFT→OPEN→PAID/VOID), update, log audit
  - `listPayments(query)` - Validate query, call repository, format amounts
  - `getPaymentDetails(paymentId)` - Validate UUID, fetch payment with related data
  - `refundPayment(adminId, paymentId, amount, reason, context)` - Validate amount ≤ paid amount, create refund, log audit
  - `getFailedPaymentsReport(query)` - Validate dates, aggregate failed payments, calculate metrics
  - `getRevenueAnalytics(query)` - Validate groupBy (daily/weekly/monthly), aggregate revenue, calculate growth
  - `getOutstandingInvoices(query)` - Calculate aging (0-30, 31-60, 61-90, 90+ days), sum totals
  - All services call `createAuditLog` for state changes
  - Files: src/module/admin/billing/billing.service.js
  - Verify: Run `node -e "import('./src/module/admin/billing/billing.service.js').then(() => console.log('Service loaded'))"` - imports without error

- [ ] **4. Create billing.controller.js with HTTP handlers**
  - `listInvoicesHandler(req, reply)` - GET /api/v1/admin/billing/invoices - Call service, return 200 with successResponse
  - `getInvoiceDetailsHandler(req, reply)` - GET /api/v1/admin/billing/invoices/:id - Validate UUID, return 200 or 404
  - `updateInvoiceStatusHandler(req, reply)` - PATCH /api/v1/admin/billing/invoices/:id/status - Validate status, return 200
  - `listPaymentsHandler(req, reply)` - GET /api/v1/admin/billing/payments - Call service, return 200
  - `getPaymentDetailsHandler(req, reply)` - GET /api/v1/admin/billing/payments/:id - Return 200 or 404
  - `refundPaymentHandler(req, reply)` - POST /api/v1/admin/billing/payments/:id/refund - Validate amount, return 201
  - `getFailedPaymentsReportHandler(req, reply)` - GET /api/v1/admin/billing/reports/failed-payments - Return 200
  - `getRevenueAnalyticsHandler(req, reply)` - GET /api/v1/admin/billing/analytics/revenue - Return 200
  - `getOutstandingInvoicesHandler(req, reply)` - GET /api/v1/admin/billing/invoices/outstanding - Return 200
  - Standard error handling: ZodError → 400, 404 → 404, 409 → 409, else → 500
  - Extract context from request: `{ ipAddress: req.ip, userAgent: req.headers['user-agent'], adminId: req.admin.id }`
  - Files: src/module/admin/billing/billing.controller.js
  - Verify: Run `node -e "import('./src/module/admin/billing/billing.controller.js').then(() => console.log('Controller loaded'))"` - imports without error

- [ ] **5. Create billing.routes.js with Fastify routes**
  - Register routes on `/api/v1/admin/billing` prefix
  - All routes use `requireAdmin` middleware (BILLING_ADMIN or SUPER_ADMIN)
  - GET /invoices - List invoices with filters (status, companyId, date range)
  - GET /invoices/:id - Invoice details
  - PATCH /invoices/:id/status - Update status (BILLING_ADMIN only)
  - GET /payments - List payments
  - GET /payments/:id - Payment details
  - POST /payments/:id/refund - Refund payment (BILLING_ADMIN only)
  - GET /reports/failed-payments - Failed payments report
  - GET /analytics/revenue - Revenue analytics with groupBy
  - GET /invoices/outstanding - Outstanding invoices report
  - Add Swagger schemas for all routes (querystring, params, body, responses)
  - Files: src/module/admin/billing/billing.routes.js
  - Verify: Run `node src/server.js` and check `/documentation` - billing routes appear in Swagger UI

- [ ] **6. Register billing routes in main admin routes**
  - Import billing routes in src/routes/admin.routes.js or equivalent
  - Register under `/billing` prefix: `fastify.register(billingRoutes, { prefix: '/billing' })`
  - Files: src/routes/admin.routes.js
  - Verify: Run `node src/server.js` and curl `http://localhost:3000/api/v1/admin/billing/invoices` with admin token - returns 200 or 401

---

## MODULE 7: Usage & Quotas (SA-046 to SA-051) - 6 Endpoints

### Module Structure
```
src/module/admin/usage/
├── usage.repository.js     # Prisma queries for UsageCounter, UsageEvent
├── usage.service.js        # Aggregation logic, limit calculations
├── usage.controller.js     # HTTP handlers
└── usage.routes.js         # Route definitions
```

### Implementation Steps

- [ ] **7. Create usage validators in src/validators/admin.validator.js**
  - Add Zod schemas: `companyUsageQuerySchema`, `usageHistoryQuerySchema`, `usageAlertQuerySchema`, `resetUsageCounterSchema`
  - Query params: companyId (required UUID), metric (optional string), dateFrom, dateTo, page, limit
  - Reset schema: { companyId, metric, resetToValue } with BigInt support
  - Files: src/validators/admin.validator.js
  - Verify: Run `node -e "import('./src/validators/admin.validator.js').then(m => console.log('Validators:', Object.keys(m)))"` - new schemas appear

- [ ] **8. Create usage.repository.js with Prisma queries**
  - `getCompanyUsageOverview(companyId, periodStart)` - Aggregate UsageCounter by metric for current period
  - `getDetailedUsageByMetric(companyId, metric, dateFrom, dateTo)` - Get UsageEvent history grouped by day
  - `resetUsageCounter(companyId, metric, resetToValue)` - Update UsageCounter.currentValue in transaction
  - `getUsageHistory({ companyId, metric, page, limit, dateFrom, dateTo })` - Paginated UsageEvent list with filters
  - `getNearLimitCompanies(threshold)` - Find companies where currentValue ≥ (limitValue * threshold)
  - `getExceededLimitCompanies()` - Find companies where currentValue > limitValue (join PlanLimit)
  - Files: src/module/admin/usage/usage.repository.js
  - Verify: Run `node -e "import('./src/module/admin/usage/usage.repository.js').then(() => console.log('Repository loaded'))"` - no errors

- [ ] **9. Create usage.service.js with business logic**
  - `getCompanyUsageOverview(companyId)` - Validate UUID, fetch counters, join with PlanLimit to show remaining quota
  - `getDetailedUsageByMetric(companyId, metric, query)` - Validate dates, aggregate events, calculate daily/hourly breakdown
  - `resetUsageCounter(adminId, companyId, metric, context)` - SUPER_ADMIN only check, validate metric exists, reset counter, log audit with old/new values
  - `getUsageHistory(query)` - Validate pagination, fetch events with metadata
  - `getNearLimitAlerts(threshold)` - Fetch companies at ≥80% (configurable) of limit, return alert list
  - `getExceededLimitAlerts()` - Fetch companies over limit, include overage amount
  - Files: src/module/admin/usage/usage.service.js
  - Verify: Run `node -e "import('./src/module/admin/usage/usage.service.js').then(() => console.log('Service loaded'))"` - no errors

- [ ] **10. Create usage.controller.js with HTTP handlers**
  - `getCompanyUsageOverviewHandler(req, reply)` - GET /api/v1/admin/usage/companies/:companyId/overview - Return usage summary
  - `getDetailedUsageByMetricHandler(req, reply)` - GET /api/v1/admin/usage/companies/:companyId/metrics/:metric - Return detailed breakdown
  - `resetUsageCounterHandler(req, reply)` - POST /api/v1/admin/usage/companies/:companyId/metrics/:metric/reset - SUPER_ADMIN only, return 200
  - `getUsageHistoryHandler(req, reply)` - GET /api/v1/admin/usage/history - Paginated event log
  - `getNearLimitAlertsHandler(req, reply)` - GET /api/v1/admin/usage/alerts/near-limit - Return companies near limit
  - `getExceededLimitAlertsHandler(req, reply)` - GET /api/v1/admin/usage/alerts/exceeded - Return companies over limit
  - Files: src/module/admin/usage/usage.controller.js
  - Verify: Run `node -e "import('./src/module/admin/usage/usage.controller.js').then(() => console.log('Controller loaded'))"` - no errors

- [ ] **11. Create usage.routes.js and register**
  - Register routes on `/api/v1/admin/usage` prefix
  - GET /companies/:companyId/overview - requireAdmin
  - GET /companies/:companyId/metrics/:metric - requireAdmin
  - POST /companies/:companyId/metrics/:metric/reset - requireSuperAdmin
  - GET /history - requireAdmin
  - GET /alerts/near-limit - requireAdmin
  - GET /alerts/exceeded - requireAdmin
  - Add Swagger schemas for all routes
  - Register in main admin routes file
  - Files: src/module/admin/usage/usage.routes.js, src/routes/admin.routes.js
  - Verify: Run `node src/server.js` and check Swagger UI - usage routes visible; curl GET /usage/alerts/near-limit with token returns 200

---

## MODULE 8: Enhanced Dashboard Metrics (SA-052 to SA-057) - 6 Endpoints

### Module Structure
```
src/module/admin/dashboard/
├── dashboard.repository.js   # Aggregate queries across Company, User, Project, Payment
├── dashboard.service.js      # Metrics calculations, growth percentages
├── dashboard.controller.js   # HTTP handlers
└── dashboard.routes.js       # Route definitions
```

### Implementation Steps

- [ ] **12. Create dashboard validators in src/validators/admin.validator.js**
  - Add Zod schemas: `growthMetricsQuerySchema`, `revenueOverviewQuerySchema`, `subscriptionChartQuerySchema`, `activityFeedQuerySchema`
  - Query params: period (enum: 7d, 30d, 90d, 1y), dateFrom, dateTo, groupBy (day/week/month), page, limit
  - Files: src/validators/admin.validator.js
  - Verify: Run `node -e "import('./src/validators/admin.validator.js').then(m => console.log('Dashboard validators loaded'))"` - no errors

- [ ] **13. Create dashboard.repository.js with aggregate queries**
  - `getCompanyGrowth({ dateFrom, dateTo, groupBy })` - Count new Company records grouped by period, compare with previous period
  - `getUserGrowth({ dateFrom, dateTo, groupBy })` - Count new User records grouped by period
  - `getProjectGrowth({ dateFrom, dateTo, groupBy })` - Count new Project records grouped by period
  - `getRevenueOverview({ dateFrom, dateTo, groupBy })` - Sum Payment.amount where status=SUCCESS, group by period
  - `getSubscriptionChartData({ dateFrom, dateTo })` - Count Subscription by status over time (trialing, active, cancelled)
  - `getRecentActivityFeed({ page, limit })` - Union query: recent Company/User/Project creations, Subscription changes, Payment successes - sorted by timestamp DESC
  - Files: src/module/admin/dashboard/dashboard.repository.js
  - Verify: Run `node -e "import('./src/module/admin/dashboard/dashboard.repository.js').then(() => console.log('Repository loaded'))"` - no errors

- [ ] **14. Create dashboard.service.js with metrics logic**
  - `getCompanyGrowthMetrics(query)` - Fetch growth, calculate percentage change vs previous period, format for charts
  - `getUserGrowthMetrics(query)` - Fetch user growth, add active vs invited breakdown
  - `getProjectGrowthMetrics(query)` - Fetch project growth, add stage distribution
  - `getRevenueOverview(query)` - Aggregate revenue, calculate MRR, ARR projections, growth rate
  - `getSubscriptionChartData(query)` - Fetch subscription counts by status, format for time-series chart
  - `getRecentActivityFeed(query)` - Fetch activity, format as unified feed with type, actor, description
  - Files: src/module/admin/dashboard/dashboard.service.js
  - Verify: Run `node -e "import('./src/module/admin/dashboard/dashboard.service.js').then(() => console.log('Service loaded'))"` - no errors

- [ ] **15. Create dashboard.controller.js with HTTP handlers**
  - `getCompanyGrowthMetricsHandler(req, reply)` - GET /api/v1/admin/dashboard/metrics/company-growth - Return growth data
  - `getUserGrowthMetricsHandler(req, reply)` - GET /api/v1/admin/dashboard/metrics/user-growth - Return user growth
  - `getProjectGrowthMetricsHandler(req, reply)` - GET /api/v1/admin/dashboard/metrics/project-growth - Return project growth
  - `getRevenueOverviewHandler(req, reply)` - GET /api/v1/admin/dashboard/analytics/revenue - Return revenue metrics
  - `getSubscriptionChartDataHandler(req, reply)` - GET /api/v1/admin/dashboard/charts/subscriptions - Return chart data
  - `getRecentActivityFeedHandler(req, reply)` - GET /api/v1/admin/dashboard/activity - Paginated activity feed
  - Files: src/module/admin/dashboard/dashboard.controller.js
  - Verify: Run `node -e "import('./src/module/admin/dashboard/dashboard.controller.js').then(() => console.log('Controller loaded'))"` - no errors

- [ ] **16. Create dashboard.routes.js and register**
  - Register routes on `/api/v1/admin/dashboard` prefix
  - GET /metrics/company-growth - requireAdmin
  - GET /metrics/user-growth - requireAdmin
  - GET /metrics/project-growth - requireAdmin
  - GET /analytics/revenue - requireAdmin (BILLING_ADMIN or SUPER_ADMIN)
  - GET /charts/subscriptions - requireAdmin
  - GET /activity - requireAdmin with pagination
  - Add Swagger schemas with chart data formats
  - Register in main admin routes
  - Files: src/module/admin/dashboard/dashboard.routes.js, src/routes/admin.routes.js
  - Verify: Run `node src/server.js` and curl GET /dashboard/metrics/company-growth with token - returns 200 with growth data

---

## MODULE 9: Project Oversight (SA-058 to SA-061) - 4 Endpoints

### Module Structure
```
src/module/admin/projects/
├── projects.repository.js   # Prisma queries for Project model
├── projects.service.js      # Project aggregation, filtering
├── projects.controller.js   # HTTP handlers
└── projects.routes.js       # Route definitions
```

### Implementation Steps

- [ ] **17. Create projects validators in src/validators/admin.validator.js**
  - Add Zod schemas: `listProjectsQuerySchema`, `projectDistributionQuerySchema`
  - Query params: companyId (optional UUID), status (ACTIVE, ON_HOLD, COMPLETED, CANCELLED, ARCHIVED), stage (INTAKE, QUOTATION, STUDY, DOCUMENTATION, DESIGN, VERIFICATION, PUBLISHED, EXECUTION, QA, DELIVERED), ownerId, dateFrom, dateTo, page, limit, sortBy, sortOrder
  - Files: src/validators/admin.validator.js
  - Verify: Run `node -e "import('./src/validators/admin.validator.js').then(m => console.log('Project validators loaded'))"` - no errors

- [ ] **18. Create projects.repository.js with Prisma queries**
  - `findProjects({ page, limit, companyId, status, stage, ownerId, dateFrom, dateTo, sortBy, sortOrder })` - List projects with filters, include company, owner, member count
  - `findProjectById(projectId)` - Get project details with company, owner, members, assignments, documents
  - `getProjectStageDistribution({ companyId, dateFrom, dateTo })` - Count projects grouped by stage
  - `getProjectStatusDistribution({ companyId, dateFrom, dateTo })` - Count projects grouped by status
  - Files: src/module/admin/projects/projects.repository.js
  - Verify: Run `node -e "import('./src/module/admin/projects/projects.repository.js').then(() => console.log('Repository loaded'))"` - no errors

- [ ] **19. Create projects.service.js with business logic**
  - `listProjects(query)` - Validate query, call repository, add pagination, calculate project health scores
  - `getProjectDetails(projectId)` - Validate UUID, fetch project with relations, calculate progress percentage
  - `getProjectStageDistribution(query)` - Aggregate by stage, calculate percentages
  - `getProjectStatusDistribution(query)` - Aggregate by status, calculate percentages
  - Files: src/module/admin/projects/projects.service.js
  - Verify: Run `node -e "import('./src/module/admin/projects/projects.service.js').then(() => console.log('Service loaded'))"` - no errors

- [ ] **20. Create projects.controller.js and routes**
  - `listProjectsHandler(req, reply)` - GET /api/v1/admin/projects - Return paginated projects
  - `getProjectDetailsHandler(req, reply)` - GET /api/v1/admin/projects/:id - Return project details
  - `getProjectStageDistributionHandler(req, reply)` - GET /api/v1/admin/projects/charts/stage-distribution - Return stage counts
  - `getProjectStatusDistributionHandler(req, reply)` - GET /api/v1/admin/projects/charts/status-distribution - Return status counts
  - Create projects.routes.js with all routes using requireAdmin
  - Register in main admin routes
  - Files: src/module/admin/projects/projects.controller.js, src/module/admin/projects/projects.routes.js, src/routes/admin.routes.js
  - Verify: Run `node src/server.js` and curl GET /projects with token - returns 200 with projects list

---

## MODULE 10: Audit Logs & Reporting (SA-062 to SA-069) - 8 Endpoints

### Module Structure
```
src/module/admin/audit/
├── audit.repository.js      # Prisma queries for PlatformAuditLog, SecurityEvent
├── audit.service.js         # Filtering, export generation (CSV/JSON)
├── audit.controller.js      # HTTP handlers with streaming for exports
└── audit.routes.js          # Route definitions
```

### Implementation Steps

- [ ] **21. Create audit validators in src/validators/admin.validator.js**
  - Add Zod schemas: `auditLogQuerySchema`, `exportAuditLogsSchema`, `securityEventsQuerySchema`, `failedLoginQuerySchema`
  - Query params: adminId, companyId, action (enum or string), entityType, entityId, dateFrom, dateTo, page, limit, sortBy, sortOrder
  - Export schema: { format: enum('CSV', 'JSON'), filters: object, maxRecords: number max 10000 }
  - Security event types: LOGIN_SUCCESS, LOGIN_FAILED, LOGOUT, PASSWORD_CHANGED, PASSWORD_RESET, MFA_ENABLED, MFA_DISABLED, SESSION_REVOKED, ACCOUNT_LOCKED, ACCOUNT_UNLOCKED, SUSPICIOUS_ACTIVITY
  - Files: src/validators/admin.validator.js
  - Verify: Run `node -e "import('./src/validators/admin.validator.js').then(m => console.log('Audit validators loaded'))"` - no errors

- [ ] **22. Create audit.repository.js with Prisma queries**
  - `findAuditLogs({ page, limit, adminId, companyId, action, entityType, entityId, dateFrom, dateTo, sortBy, sortOrder })` - List audit logs with filters, include admin relation
  - `findAuditLogById(auditLogId)` - Get single audit log with full details
  - `exportAuditLogs({ filters, format, maxRecords })` - Fetch audit logs for export (no pagination, capped at maxRecords)
  - `findSecurityEvents({ page, limit, companyId, userId, type, dateFrom, dateTo })` - List security events with filters
  - `findFailedLoginAttempts({ page, limit, email, ipAddress, dateFrom, dateTo })` - Filter security events where type=LOGIN_FAILED
  - Files: src/module/admin/audit/audit.repository.js
  - Verify: Run `node -e "import('./src/module/admin/audit/audit.repository.js').then(() => console.log('Repository loaded'))"` - no errors

- [ ] **23. Create audit.service.js with export logic**
  - `listAuditLogs(query)` - Validate query, call repository, add pagination
  - `getAuditLogDetails(auditLogId)` - Validate UUID, fetch log, format oldValues/newValues for display
  - `exportAuditLogs(query, format)` - Validate format, fetch logs, generate CSV (use csv-stringify or manual) or JSON, return stream or buffer
  - `listSecurityEvents(query)` - Validate query, call repository, add pagination
  - `getSecurityEventDetails(eventId)` - Fetch single event with metadata
  - `listFailedLoginAttempts(query)` - Filter security events, aggregate by IP/email for pattern detection
  - Files: src/module/admin/audit/audit.service.js
  - Verify: Run `node -e "import('./src/module/admin/audit/audit.service.js').then(() => console.log('Service loaded'))"` - no errors

- [ ] **24. Create audit.controller.js with HTTP handlers**
  - `listAuditLogsHandler(req, reply)` - GET /api/v1/admin/audit/logs - Return paginated logs
  - `getAuditLogDetailsHandler(req, reply)` - GET /api/v1/admin/audit/logs/:id - Return log details
  - `exportAuditLogsHandler(req, reply)` - POST /api/v1/admin/audit/logs/export - Generate and stream CSV/JSON file with Content-Disposition header
  - `listSecurityEventsHandler(req, reply)` - GET /api/v1/admin/audit/security-events - Return paginated events
  - `getSecurityEventDetailsHandler(req, reply)` - GET /api/v1/admin/audit/security-events/:id - Return event details
  - `listFailedLoginAttemptsHandler(req, reply)` - GET /api/v1/admin/audit/failed-logins - Return failed attempts with aggregation
  - Files: src/module/admin/audit/audit.controller.js
  - Verify: Run `node -e "import('./src/module/admin/audit/audit.controller.js').then(() => console.log('Controller loaded'))"` - no errors

- [ ] **25. Create audit.routes.js and register**
  - Register routes on `/api/v1/admin/audit` prefix
  - GET /logs - requireAdmin with filters
  - GET /logs/:id - requireAdmin
  - POST /logs/export - requireAdmin (SUPER_ADMIN or OPERATIONS_ADMIN), returns file download
  - GET /security-events - requireAdmin
  - GET /security-events/:id - requireAdmin
  - GET /failed-logins - requireAdmin
  - Add Swagger schemas for all routes (export endpoint with binary response)
  - Register in main admin routes
  - Files: src/module/admin/audit/audit.routes.js, src/routes/admin.routes.js
  - Verify: Run `node src/server.js` and curl GET /audit/logs with token - returns 200; POST /audit/logs/export returns CSV file

---

## MODULE 11: Platform Settings (SA-070 to SA-073) - 4 Endpoints

### Module Structure
```
src/module/admin/settings/
├── settings.repository.js   # CRUD for PlatformSettings (new model if not exists)
├── settings.service.js      # Validation, feature flag logic
├── settings.controller.js   # HTTP handlers
└── settings.routes.js       # Route definitions
```

### Implementation Steps

- [ ] **26. Add PlatformSettings model to Prisma schema if missing**
  - Check if PlatformSettings model exists in prisma/schema.prisma
  - If not, add model: `model PlatformSettings { id String @id @default(uuid()), key String @unique, value Json, description String?, isActive Boolean @default(true), createdAt DateTime @default(now()), updatedAt DateTime @updatedAt }`
  - Run `prisma db push` or create migration
  - Files: prisma/schema.prisma
  - Verify: Run `npx prisma generate` and check `node_modules/.prisma/client` - PlatformSettings model exists

- [ ] **27. Create settings validators in src/validators/admin.validator.js**
  - Add Zod schemas: `updateSettingSchema`, `featureFlagSchema`, `toggleFeatureFlagSchema`
  - Schemas: { key: string, value: JSON, description: string optional }, { key: string, isActive: boolean }
  - Files: src/validators/admin.validator.js
  - Verify: Run `node -e "import('./src/validators/admin.validator.js').then(m => console.log('Settings validators loaded'))"` - no errors

- [ ] **28. Create settings.repository.js with Prisma queries**
  - `findAllSettings()` - List all PlatformSettings
  - `findSettingByKey(key)` - Get single setting by key
  - `updateSetting(key, value, description)` - Upsert setting (create if not exists, update if exists)
  - `listFeatureFlags()` - Filter settings where key starts with 'feature_' or have type field = 'FEATURE_FLAG'
  - `toggleFeatureFlag(key, isActive)` - Update isActive boolean for feature flag
  - Files: src/module/admin/settings/settings.repository.js
  - Verify: Run `node -e "import('./src/module/admin/settings/settings.repository.js').then(() => console.log('Repository loaded'))"` - no errors

- [ ] **29. Create settings.service.js with business logic**
  - `viewPlatformSettings()` - Fetch all settings, group by category (parse from key prefix)
  - `updatePlatformSetting(adminId, key, value, description, context)` - Validate key format, update setting, log audit with old/new values
  - `listFeatureFlags()` - Fetch feature flags, format as array with enabled/disabled status
  - `toggleFeatureFlag(adminId, key, isActive, context)` - Validate key exists, toggle flag, log audit
  - Files: src/module/admin/settings/settings.service.js
  - Verify: Run `node -e "import('./src/module/admin/settings/settings.service.js').then(() => console.log('Service loaded'))"` - no errors

- [ ] **30. Create settings.controller.js and routes**
  - `viewPlatformSettingsHandler(req, reply)` - GET /api/v1/admin/settings - Return all settings (SUPER_ADMIN only)
  - `updatePlatformSettingHandler(req, reply)` - PATCH /api/v1/admin/settings/:key - Update setting (SUPER_ADMIN only)
  - `listFeatureFlagsHandler(req, reply)` - GET /api/v1/admin/settings/feature-flags - Return feature flags
  - `toggleFeatureFlagHandler(req, reply)` - PATCH /api/v1/admin/settings/feature-flags/:key - Toggle flag (SUPER_ADMIN only)
  - Create settings.routes.js with all routes using requireSuperAdmin
  - Register in main admin routes
  - Files: src/module/admin/settings/settings.controller.js, src/module/admin/settings/settings.routes.js, src/routes/admin.routes.js
  - Verify: Run `node src/server.js` and curl GET /settings with SUPER_ADMIN token - returns 200 with settings list

---

## MODULE 12: Support & Operations (SA-074 to SA-078) - 5 Endpoints

### Module Structure
```
src/module/admin/operations/
├── operations.repository.js # Raw queries for health checks, database stats
├── operations.service.js    # Health monitoring, job management
├── operations.controller.js # HTTP handlers
└── operations.routes.js     # Route definitions
```

### Implementation Steps

- [ ] **31. Create operations validators in src/validators/admin.validator.js**
  - Add Zod schemas: `healthCheckQuerySchema`, `jobRetrySchema`
  - Schemas: { checkType: enum('all', 'database', 'redis', 'storage'), includeDetails: boolean }, { jobId: UUID, retryCount: number min 1 max 5 }
  - Files: src/validators/admin.validator.js
  - Verify: Run `node -e "import('./src/validators/admin.validator.js').then(m => console.log('Operations validators loaded'))"` - no errors

- [ ] **32. Create operations.repository.js with system queries**
  - `checkDatabaseHealth()` - Execute raw query `SELECT 1`, measure response time, return { status: 'healthy'|'degraded'|'down', latency: ms }
  - `getDatabaseStatistics()` - Execute `SELECT * FROM pg_stat_database WHERE datname = current_database()`, return connection count, transaction stats, cache hit ratio
  - `getStorageUsageReport()` - Aggregate FileAsset.fileSize by company, return total storage per company with percentage of plan limit
  - `getBackgroundJobStatus()` - Query BackgroundJob table (if exists) or return mock data: { pending, running, failed, completed }
  - `retryBackgroundJob(jobId)` - Update job status to 'pending' and increment retry count
  - Files: src/module/admin/operations/operations.repository.js
  - Verify: Run `node -e "import('./src/module/admin/operations/operations.repository.js').then(() => console.log('Repository loaded'))"` - no errors

- [ ] **33. Create operations.service.js with monitoring logic**
  - `getServiceHealthChecks(query)` - Check database, Redis (if configured), storage, return aggregated health status
  - `getDatabaseStatistics()` - Fetch database stats, calculate derived metrics (avg query time, connection pool usage)
  - `getStorageUsageReport()` - Aggregate storage by company, sort by usage, return top 10 and total
  - `getBackgroundJobStatus()` - Fetch job counts, calculate failure rate, return job queue health
  - `retryBackgroundJob(adminId, jobId, context)` - Validate job exists, check retry limit, retry job, log audit
  - Files: src/module/admin/operations/operations.service.js
  - Verify: Run `node -e "import('./src/module/admin/operations/operations.service.js').then(() => console.log('Service loaded'))"` - no errors

- [ ] **34. Create operations.controller.js with HTTP handlers**
  - `getServiceHealthChecksHandler(req, reply)` - GET /api/v1/admin/operations/health - Return health status (OPERATIONS_ADMIN or SUPER_ADMIN)
  - `getDatabaseStatisticsHandler(req, reply)` - GET /api/v1/admin/operations/database/stats - Return DB stats
  - `getStorageUsageReportHandler(req, reply)` - GET /api/v1/admin/operations/storage/usage - Return storage report
  - `getBackgroundJobStatusHandler(req, reply)` - GET /api/v1/admin/operations/jobs/status - Return job status
  - `retryBackgroundJobHandler(req, reply)` - POST /api/v1/admin/operations/jobs/:jobId/retry - Retry job (OPERATIONS_ADMIN only)
  - Files: src/module/admin/operations/operations.controller.js
  - Verify: Run `node -e "import('./src/module/admin/operations/operations.controller.js').then(() => console.log('Controller loaded'))"` - no errors

- [ ] **35. Create operations.routes.js and register**
  - Register routes on `/api/v1/admin/operations` prefix
  - GET /health - requireAdmin (any admin can check health)
  - GET /database/stats - requireAdmin (OPERATIONS_ADMIN or SUPER_ADMIN)
  - GET /storage/usage - requireAdmin
  - GET /jobs/status - requireAdmin
  - POST /jobs/:jobId/retry - requireSuperAdmin or requireOperationsAdmin
  - Add Swagger schemas for all routes
  - Register in main admin routes
  - Files: src/module/admin/operations/operations.routes.js, src/routes/admin.routes.js
  - Verify: Run `node src/server.js` and curl GET /operations/health with token - returns 200 with health status

---

## INTEGRATION & TESTING

- [ ] **36. Create comprehensive test data seeding script**
  - Create seed script in `prisma/seed-admin-modules.js` or extend existing seed
  - Seed data: 5 companies with subscriptions, 50 invoices (various statuses), 100 payments (some failed), usage counters for each company, 50 projects across companies, 200+ audit log entries, 30 security events (including failed logins), platform settings records, feature flags
  - Run seed: `node prisma/seed-admin-modules.js`
  - Files: prisma/seed-admin-modules.js
  - Verify: Run `node prisma/seed-admin-modules.js` and check database - tables populated with test data

- [ ] **37. Manual API testing with Postman/Thunder Client**
  - Test each endpoint with valid/invalid inputs
  - Test permission checks: SUPER_ADMIN, BILLING_ADMIN, OPERATIONS_ADMIN, SUPPORT_ADMIN access levels
  - Test pagination, filtering, sorting on all list endpoints
  - Test export functionality (CSV/JSON download)
  - Test error cases: 400, 401, 403, 404, 409, 500
  - Create test collection document or Postman collection
  - Files: .agents/tasks/modules-6-12-tests.md (test results log)
  - Verify: All 42 endpoints return expected responses; Swagger UI shows all routes correctly

- [ ] **38. Audit log verification across all modules**
  - Trigger state changes in each module (create invoice, refund payment, reset usage, toggle feature flag, retry job)
  - Query PlatformAuditLog table for each action
  - Verify oldValues/newValues are captured correctly
  - Verify adminId, ipAddress, userAgent, entityType, entityId are logged
  - Files: N/A (verification step)
  - Verify: Query `SELECT action, entityType, COUNT(*) FROM platform_audit_logs GROUP BY action, entityType` - shows audit entries for all implemented actions

- [ ] **39. Performance testing for aggregate queries**
  - Test dashboard metrics endpoints with large date ranges
  - Test usage history with 10000+ events
  - Test audit log export with maxRecords=10000
  - Measure response times, ensure <2s for most queries, <5s for exports
  - Add database indexes if queries are slow:
    - `CREATE INDEX idx_usage_events_company_metric ON usage_events(company_id, metric, created_at)`
    - `CREATE INDEX idx_platform_audit_logs_filters ON platform_audit_logs(admin_id, company_id, action, created_at)`
    - `CREATE INDEX idx_payments_company_status ON payments(company_id, status, created_at)`
  - Files: N/A (performance verification)
  - Verify: Run `EXPLAIN ANALYZE` on slow queries - indexes are being used; response times meet thresholds

- [ ] **40. Documentation update**
  - Update API documentation or create admin API guide in docs/admin-api.md
  - Document each module's endpoints with examples
  - Document permission requirements (which roles can access which endpoints)
  - Document audit log actions and when they're triggered
  - Document feature flag keys and their effects
  - Files: docs/admin-api.md
  - Verify: Documentation file exists and covers all 42 endpoints with examples

---

## VERIFICATION SUMMARY

**Final Integration Test:**
- Start server: `node src/server.js`
- Access Swagger UI: `http://localhost:3000/documentation`
- Verify all 42 endpoints are listed under correct modules
- Authenticate as SUPER_ADMIN, get token
- Run integration test script that hits each endpoint once
- Check logs for errors
- Query audit_logs table: `SELECT COUNT(*) FROM platform_audit_logs` - shows new entries

**Success Criteria:**
- All 42 endpoints return 200/201 for valid requests
- All endpoints return correct error codes for invalid requests
- Audit logs are created for all state changes
- Swagger documentation is complete
- Permission checks are enforced
- Pagination, filtering, sorting work on all list endpoints
- CSV/JSON export generates valid files
- Dashboard metrics return accurate aggregations
- No console errors or warnings on server startup

---

## NOTES

**Audit Logging Strategy:**
- Every create/update/delete operation calls `createAuditLog` from `auth.repository.js`
- Audit actions follow naming convention: `{ENTITY}_{ACTION}` (e.g., INVOICE_STATUS_CHANGED, USAGE_COUNTER_RESET, FEATURE_FLAG_TOGGLED)
- oldValues and newValues capture state changes for rollback capability
- ipAddress and userAgent are captured from request for security tracking

**Permission Model:**
- SUPER_ADMIN: Full access to all endpoints
- BILLING_ADMIN: Billing, payments, invoices (Module 6)
- OPERATIONS_ADMIN: Usage, quotas, operations, health checks (Modules 7, 12)
- SUPPORT_ADMIN: View-only access to dashboard, projects, audit logs (Modules 8, 9, 10)
- Use middleware: `requireSuperAdmin`, `requireAdmin`, custom `requireBillingAdmin`, `requireOperationsAdmin`

**Special Considerations:**
- **BigInt handling:** UsageCounter.currentValue and PlanLimit.limitValue are BigInt - convert to string in JSON responses
- **Date filtering:** All date queries accept ISO 8601 strings, convert to Date objects in service layer
- **CSV export:** Escape special characters, use proper Content-Disposition header with filename
- **Aggregation performance:** Add database indexes on filtered/sorted columns to optimize dashboard queries
- **Feature flags:** Store in PlatformSettings table with key prefix 'feature_' for easy filtering

**Error Handling Pattern (consistent across all controllers):**
```javascript
try {
  const result = await service.method(params);
  return reply.code(200).send(successResponse(result, message));
} catch (error) {
  if (error.name === 'ZodError') return reply.code(400).send(errorResponse('VALIDATION_ERROR', error.errors[0].message));
  if (error.statusCode === 404) return reply.code(404).send(errorResponse(error.code, error.message));
  if (error.code === 'P2002') return reply.code(409).send(errorResponse('DUPLICATE_ENTRY', message));
  req.log.error({ error }, 'Operation failed');
  return reply.code(500).send(errorResponse('INTERNAL_SERVER_ERROR', message));
}
```

**Dependencies (already installed):**
- @prisma/client: Database ORM
- zod: Schema validation
- fastify: HTTP framework
- No additional npm packages needed for CSV export (can implement manually or use built-in streams)

---

**END OF PLAN**

Total Implementation Items: 40
Modules: 7 (Billing, Usage, Dashboard, Projects, Audit, Settings, Operations)
Endpoints: 42 (9+6+6+4+8+4+5)
Estimated Implementation Time: 3-4 days for complete implementation and testing
