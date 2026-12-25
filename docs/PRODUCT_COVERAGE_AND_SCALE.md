# ProjectHub v1.2 — reference-design audit and capacity plan

## Product baseline
The supplied ER diagrams and dashboard concepts describe an end-to-end SaaS with distinct customer, BDE, accounts, development head, backend/frontend head, design and QA head, and contributor workflows. This assessment counts capability groups, not pixels or raw database tables. The current Prisma schema has 120 models (including the new sprint model). A database model alone is not an implemented feature.

**Scoring**: 2 = core workflow has source/API and a usable UI or explicit backend-only capability; 1 = partial/shared implementation or incomplete role-specific experience; 0 = missing recognizable working implementation. All 36 groups weighted equally. This is source-coverage estimation, not a claim of production acceptance or exact mockup parity. Source inspection and regression tests cannot replace running every role with a real database.

| Group | Score / 2 | Evidence and remaining work |
|---|---:|---|
| Tenant onboarding, plan/subscription | 2 | Tenant auth/billing and platform plan modules; production provider checks separately needed. |
| Users, roles, permissions, invitations | 2 | Prisma RBAC + tenant roles/users/auth pages. |
| Teams, departments and hierarchy | 2 | Teams routes/page, manager and department associations. |
| Tenant/project/member isolation | 1 | New workspace/RAG enforce strict policy; older endpoints need full review. |
| Separate customer authentication | 2 | CustomerAccount/Session and customer login. |
| Customer projects and quotations | 2 | Customer overview, quote response and project endpoints. |
| Full customer dashboard and ten-screen portal | 1 | Shared basic portal; files, meetings, granular tasks and invoices need dedicated experiences. |
| BDE leads and clients | 1 | Lead/client/intake models and intake page; full CRM pipeline/activities UX missing. |
| Quote creation/approval/conversion | 2 | Quotation routes/page and lifecycle integration. |
| BDE follow-ups, conversion reports | 1 | Calendar and basic intake/analytics; dedicated lead activities/due reminders/reporting incomplete. |
| Accounts invoices/payments | 1 | SaaS billing records/admin and tenant billing; separate customer project ledger incomplete. |
| Expenses, project costing and profitability | 0 | No complete project financial/expense accounting workflow verified. |
| Project lifecycle and handoff | 2 | Ten-stage lifecycle, stage history and gates. |
| Configurable workflow designer/rules | 0 | Existing stage machine is fixed; no complete custom workflow designer. |
| Documentation versions and publication | 2 | Document creation/review and new atomic verified version publication. |
| Section-level documentation and POC/handbook | 1 | Models for sections, POC and handbook; complete UI/service parity not demonstrated. |
| Design asset versions/review | 1 | Design workflow tab and models; specialized design asset library and role dashboard incomplete. |
| Role-specific portal dashboards | 1 | Shared permission-driven My Role Workspace; dedicated persona analytics missing. |
| Tasks, subtasks and comments | 2 | Task tree, task/comment routes and workspace. |
| Kanban, backlog and sprint planning | 2 | New board, story points, sprint lifecycle, strict scoped mutations. |
| Epics, dependencies, milestones, releases | 0 | No full linked-issue/release management product flow. |
| Time logs, estimates and capacity | 1 | Task estimated/actual minutes; timesheets and capacity analytics incomplete. |
| QA test cases/runs/execution | 2 | QA routes and workspace test cases/run functionality. |
| Defects and QA signoff | 2 | Defect states, QA review and delivery gate. |
| QA automation, coverage, environments | 0 | No verified automation runner or environment/coverage telemetry. |
| Files, resources and versions | 1 | File module and assets/version models; granular role/version UX incomplete. |
| Conversations and project chat | 2 | Tenant chat routes/page with message models. |
| Calendar and meetings | 1 | Calendar/event/participant module; actual meeting integrations and full meeting workflow pending. |
| Customer/team support desk | 2 | Support ticket routes, UI and customer ticket comments. |
| Notifications | 2 | Notifications and delivery records/tenant notification page. |
| Code reviews, repository, deployment/monitoring | 0 | No full scoped Git provider/CI/CD and telemetry experience. |
| Design system/brand kits and mentorship/learning | 0 | No complete learning or design-system workflow. |
| Reporting and analytics | 1 | Shared analytics and export support; role-specific datasets/graphs incomplete. |
| AI Copilot + project RAG | 1 | Nine original draft actions plus new scoped source-grounded lexical RAG; semantic vector index, model evaluation and durable conversations pending. |
| Integration, automation, webhooks | 1 | API key, webhook, rule models/routes; full reliable queue, retries and integrations not verified. |
| 100k concurrent production readiness | 0 | Capacity target only; no distributed acceptance or soak test completed. |

**Current estimate: 44/72 points = 61.1% source coverage** (15 core, 14 partial, 7 missing groups). This is not a percentage of production readiness.

## Persona priorities
| Persona | Existing foundation | Next verifiable slice |
|---|---|---|
| Company admin / platform admin | Shared admin and tenant RBAC, subscriptions, users | Full security policy coverage, usage/tenant operations and audit drilldown |
| BDE | Intake, client/lead records and quotations | Pipeline stages, follow-ups, activity timeline, lead-source analytics |
| Accounts | Tenant SaaS billing and quotation | Separate project/customer invoices, payments, expense journal, reconciliation, receivables |
| Dev Head / Backend / Frontend Head | Project lifecycle, tasks, QA, team, documents, agile board | Role-scoped workload, review/PR links, release visibility, deployment/telemetry from authorized integrations |
| Design Head / Designer | Designs, review, version models and tasks | Asset cards, design handoff, design-system inventory, approval queue |
| QA Head / Tester | Test cases/runs, defects, signoff | Test plans, suites, release checklist, audited automation results, coverage from CI |
| Developer / Junior | Assignment, tasks, board and permitted source chat | Assigned work, standup, time log, code review links, optional learning/mentorship |
| Customer | Separate auth, projects, quotation, tickets | Customer-only progress dashboard, published files, approved updates, invoice and meeting views |

Use actor-specific acceptance cases (view, create, edit, approve, deny; same-tenant nonmember; cross-tenant; revoked role) per endpoint. Do not generate fake uptime, bug trends, code commits or financial data to fill dashboards. Build visually distinct responsive tables, compact navigation, work boards and real chart data. Product references: Atlassian agile board/backlog/sprint patterns (https://www.atlassian.com/agile/project-management/scrum-board), k6 scenario design (https://grafana.com/docs/k6/latest/using-k6/scenarios/), Google Cloud traffic and capacity planning (https://docs.cloud.google.com/architecture/infra-reliability-guide/traffic-load).

## 100,000 concurrent users: design target, not measured throughput
Define concurrency precisely: 100,000 authenticated active sessions is not 100,000 simultaneous requests or RPS. If each session averages one API action every 10 seconds, arrival rate is approximately 10,000 RPS, before background/websocket work. A 5x burst means planning for 50,000 RPS under that assumed mix. Validate actual client behavior and real capacity measurements before choosing infrastructure size.

### Incremental architecture
- CDN for static assets; WAF, load balancer and rate limits; horizontally scale stateless Fastify APIs. Keep session revocation authoritative.
- PostgreSQL HA primary, pooler (transaction pooling, verify Prisma compatibility), bounded connection budgets, partition high-volume tenant/time append-only log tables after profiling; index per real query plan. Read replicas only when consistency needs allow; migrations backward compatible.
- Redis for distributed quotas, short-lived caches with tenant/user/scope keys and invalidation; pub/sub or broker for cross-instance websocket delivery. Do not cache permission grants beyond revocation requirements.
- Separate async worker queues for provider calls, ingestion, notifications, reports, file workflows; per-tenant concurrency and token budgets, retry/backoff, dead-letter and idempotency. Never allow model output to trigger unauthorized writes.
- RAG: bounded per-request lexical retrieval now; next semantic hybrid retrieval using pgvector or dedicated search with tenant/project ACL filters **before ranking**, source versioning, document ingestion/classification, citations, abstention and adversarial eval. External provider only opt-in; evaluate DLP, contractual retention, quotas and cost. No guarantee regex detects every secret or prompt attack.
- Object storage for files and signed scoped links; scanning and async processing, backup/restore drill.
- OpenTelemetry traces, structured redacted logs, metrics and alerts for latency, error rate, pool saturation, retry backlog, tenant isolation. No production data in test fixtures.
- Rollouts: release candidates, migration dry-run, canary, rollback and centralized feature flags. Monitor cost and per-tenant fairness.

### Acceptance gates (proposed)
| Stage | Target | Gate |
|---|---|---|
| Smoke | 10 sessions | Functional roles and no isolation leak |
| Baseline | 100 then 1,000 sessions | Measure service CPU, DB connections and latency; establish thresholds |
| Load | 10,000 then 25,000 then 50,000 | Mixed read/write traffic; no DB pool exhaustion, no quota bypass |
| Target | 100,000 sessions distributed | Explicit throughput from workload, API read p95 < 350 ms, write p95 < 600 ms, unexpected errors < 0.5% (provisional targets); no cross-tenant exposure |
| Soak | 8 hours target mix | No sustained memory growth or queue backlog; backup/restore and recovery drill |
| Burst and failure | Gradual realistic bursts, dependent service loss | Bounded errors, backpressure, no data loss, graceful recovery |
 
Run only on an authorized isolated staging environment using synthetic multiple tenants/users/roles. The included staging read scenario is a starting point, not a full load suite. AI provider quotas and cost must be tested separately, not by sending 100k simultaneous external requests. No capacity certification until measured results meet the gates.

### Scale acceptance implementation update
The next acceptance slice adds a CI-only real-auth browser test (board, sprint lifecycle, stale updates, local RAG citations, read-only roles and cross-tenant deny) and 10-VU mixed API smoke. The staging harness in [scripts/load/README.md](../scripts/load/README.md) now includes global distributed VU identity, private fresh per-session fixtures, token rotation, scoped reads/writes, isolation checks, WebSocket connection profile, and a k6 Operator template. The 100,000-user target remains unmeasured until dedicated staging is authorized and actual evidence produced.

## v1.4 role portal increment
See [role portal acceptance and outstanding scope](ROLE_PORTAL_ACCEPTANCE.md). No 100k live capacity claim.

## Delivery workflow update
See [Delivery & QA workspace v1.5](DELIVERY_QA_ACCEPTANCE.md) for the current increment and remaining launch gates. The earlier score table is a historical baseline, not a new completeness estimate.
