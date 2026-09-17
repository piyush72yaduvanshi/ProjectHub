# 📘 PROJECTHUB — Master System Design, Architecture, Workflow & PRD Blueprint (v1.2)

> **The Definitive Engineering & Functional Blueprint for ProjectHub.**  
> Baseline: PRD v1.2, Developer-Ready Specification Addendum, SaaS Multi-Tenancy & Billing Architecture.

---

## 📋 Table of Contents

1. [Executive Summary & Purpose](#1-executive-summary--purpose)
2. [Product in One View & 12-Step Lifecycle](#2-product-in-one-view--12-step-lifecycle)
3. [Product Vision: From Fragmented Tools to Unified ProjectHub](#3-product-vision-from-fragmented-tools-to-unified-projecthub)
4. [High-Level System Architecture](#4-high-level-system-architecture)
5. [Roles, Org Hierarchy & Tree](#5-roles-org-hierarchy--tree)
6. [Multi-Factor Authorization Model & Policy Matrix](#6-multi-factor-authorization-model--policy-matrix)
7. [Role-Based Visibility Levels (FE / BE / Both / Overview / Full)](#7-role-based-visibility-levels)
8. [Multi-Tenant Architecture (Platform Super-Admin vs Tenant Companies)](#8-multi-tenant-architecture)
9. [SaaS Subscription, Plans, Quotas & Invoicing Engine](#9-saas-subscription-plans-quotas--invoicing-engine)
10. [End-to-End Project Lifecycle & Detailed Phases (Phases 1 to 14)](#10-end-to-end-project-lifecycle--detailed-phases)
11. [Collaborative Documentation & Versioning Engine](#11-collaborative-documentation--versioning-engine)
12. [AI Assistant Integration & Token Governance](#12-ai-assistant-integration--token-governance)
13. [Design Module & Screen Handoff](#13-design-module--screen-handoff)
14. [Verification, Publish, Lock & Post-Publish Edit Requests](#14-verification-publish-lock--post-publish-edit-requests)
15. [Junior Developer Workspace & Execution Engine](#15-junior-developer-workspace--execution-engine)
16. [Query & Conflict Management](#16-query--conflict-management)
17. [QA & Testing Engine](#17-qa--testing-engine)
18. [API Toolkit & Postman Synchronization](#18-api-toolkit--postman-synchronization)
19. [Project Chat & Multi-Channel Notifications](#19-project-chat--multi-channel-notifications)
20. [Customer-Facing POC Portal & Security](#20-customer-facing-poc-portal--security)
21. [Auto-Generated Versioned Handbook](#21-auto-generated-versioned-handbook)
22. [Employee Hierarchy Tree (Org Chart) & Monitoring Dashboards](#22-employee-hierarchy-tree-org-chart--monitoring-dashboards)
23. [SLA Clocks & Stage Monitoring](#23-sla-clocks--stage-monitoring)
24. [Authentication, Sessions & Security Events](#24-authentication-sessions--security-events)
25. [Backend Layer Responsibilities & API Contract Standards](#25-backend-layer-responsibilities--api-contract-standards)
26. [Complete 26 Screen-by-Screen UI/UX Specification](#26-complete-26-screen-by-screen-uiux-specification)
27. [Event-Driven Flow, Audit Logging & Realtime Architecture](#27-event-driven-flow-audit-logging--realtime-architecture)
28. [File Management & Object Storage Strategy](#28-file-management--object-storage-strategy)
29. [Critical Business Rules, Idempotency & Edge Cases](#29-critical-business-rules-idempotency--edge-cases)
30. [Development Roadmap, Dependency Graph & Parallel Team Strategy](#30-development-roadmap-dependency-graph--parallel-team-strategy)
31. [Testing Strategy & Acceptance Criteria](#31-testing-strategy--acceptance-criteria)
32. [Definition of Done (DoD) & Engineering Delivery Package](#32-definition-of-done-dod--engineering-delivery-package)

---

## 1. Executive Summary & Purpose

**ProjectHub** is an enterprise multi-tenant platform for unified project documentation, workflow orchestration, collaborative development, QA monitoring, and customer transparency.

### Purpose of this Document
- Acts as the single source of truth for all backend, frontend, and QA engineers.
- Integrates the **ProjectHub PRD v1.2**, the **Developer-Ready Specification Addendum**, and the **SaaS Platform Layer** (Super-Admin, Subscriptions, Usage Metering, Security Audits).
- Specifies every phase, role, authorization check, state machine, and data contract required to build and scale ProjectHub.

---

## 2. Product in One View & 12-Step Lifecycle

The system enforces a controlled 12-step lifecycle where every project transitions through sequential, verified stages:

```mermaid
flowchart TD
    S1["1. LEAD INTAKE<br/>(BDE)"] --> S2["2. QUOTATION<br/>(Accounts / BDE)"]
    S2 --> S3["3. TECHNICAL STUDY<br/>(Dev Head / TL)"]
    S3 --> S4["4. COLLABORATIVE DOCUMENTATION<br/>(Frontend / Backend / QA — AI-Assisted)"]
    S4 --> S5["5. AUTO-COMPILATION<br/>(System Master Merge)"]
    S5 --> S6["6. DESIGN HANDOFF<br/>(Design Head splits screens)"]
    S6 --> S7["7. DESIGN COMPLETION<br/>(Designers & Design Head merge)"]
    S7 --> S8["8. VERIFICATION<br/>(Dev Head / TL audit)"]
    S8 --> S9["9. PUBLISH + LOCK<br/>(Doc locks, SHA-256 hash generated)"]
    S9 --> S10["10. EXECUTION<br/>(Tasks, Junior Buffer, Queries, Conflicts)"]
    S10 --> S11["11. QA & TESTING<br/>(Test Runs, Defects, Signoff Gate)"]
    S11 --> S12["12. DELIVERY<br/>(Handbook PDF + Customer POC Portal)"]

    %% Post-publish changes
    S9 -.->|"Post-Publish Changes<br/>via Formally Approved Edit Requests"| S10
```

---

## 3. Product Vision: From Fragmented Tools to Unified ProjectHub

Traditional software development creates fragmented silos:
- BDE works in spreadsheet leads.
- Accounts generates detached PDF quotations.
- Dev Head writes unlinked technical notes.
- Frontend & Backend write conflicting specifications in disparate wikis.
- Designers work in Figma with no direct link to API parameters.
- QA tracks bugs in disconnected sheets.
- Customers ask for updates over chat.

**ProjectHub** converges these disparate touchpoints into **one project, one living document, and one continuous state machine**.

---

## 4. High-Level System Architecture

```mermaid
flowchart TB
    Internal["Internal Employees (Web App)"] --> ReactFE["React Web App"]
    Customer["External Customer"] --> POCPortal["Customer POC Portal (Subdomain)"]

    ReactFE --> FastifyAPI["Fastify API Gateway"]
    POCPortal --> FastifyAPI

    subgraph Security & Policy Layer
        FastifyAPI --> Auth["JWT & Session Auth"]
        Auth --> TenantRes["Tenant Isolation (companyId)"]
        TenantRes --> MultiRBAC["Multi-Factor RBAC Engine"]
        MultiRBAC --> QuotaGate["SaaS Plan Quota Guard"]
    end

    subgraph Business Engine Layer
        QuotaGate --> Workflow["Stage Machine & Business Services"]
        Workflow --> DocEngine["Handbook & Doc Compiler"]
        Workflow --> AIEngine["AI Writing Assistant (LLM Layer)"]
    end

    subgraph Persistence & Infrastructure
        Workflow --> PrismaClient["Prisma ORM"]
        PrismaClient --> Postgres[("PostgreSQL (Multi-tenant DB)")]
        Workflow --> MinIO["MinIO S3 Object Storage"]
        Workflow --> Redis["Redis (Cache, Sessions & Queues)"]
    end

    subgraph Background Services
        Redis --> Worker["BullMQ Background Workers"]
        Worker --> EmailNotif["Email / Slack Dispatcher"]
        Worker --> DocExport["PDF / Word Export Jobs"]
    end
```

---

## 5. Roles, Org Hierarchy & Tree

```text
PLATFORM SUPER ADMIN (Global Platform Governance)
  │
COMPANY OWNER / ADMIN (Full Company Visibility & Setup)
  │
  └── MANAGER (Monitors TLs, Approves Quotations, POC & Edit Requests)
        │
        ├── TEAM LEAD (TL) (Supervises Employees, Verifies Sections & Tasks)
        │      ├── FRONTEND DEVELOPER (Writes FE Specs & Implements UI)
        │      ├── BACKEND DEVELOPER (Writes BE/DB/API Specs & Logic)
        │      ├── QA / TESTER (Test Cases, Execution, Defects & Signoff)
        │      └── JUNIOR DEVELOPER (Works from Staging, Raises Queries)
        │
        ├── BDE (Lead Intake & Client Onboarding)
        ├── ACCOUNTS (Prepares Itemized Quotations)
        ├── DEV HEAD (Technical Study, Scope & Architecture Allocation)
        └── DESIGN HEAD (Splits, Reviews & Merges Design Screens)

EXTERNAL CUSTOMER (Read-only Token-authenticated POC View)
```

---

## 6. Multi-Factor Authorization Model & Policy Matrix

Authorization in ProjectHub is never a simple single-role check. Every access check must validate the **8-Factor Policy Matrix**:

```text
1. ROLE (e.g. Developer, Team Lead, Manager)
   +
2. TENANT SCOPE (User.companyId == Resource.companyId)
   +
3. PROJECT MEMBERSHIP (User is active in ProjectMember)
   +
4. REPORTING HIERARCHY (User reports under the supervising Manager/TL)
   +
5. EXPLICIT PROJECT PERMISSIONS (ProjectMemberPermission ALLOW / DENY overrides)
   +
6. SECTION OWNERSHIP (User is assigned owner of DocumentSection)
   +
7. ACTION TYPE (CREATE, READ, UPDATE, DELETE, SUBMIT, REVIEW, APPROVE, PUBLISH, UNLOCK)
   +
8. RESOURCE STATE (Is the document DRAFT, IN_REVIEW, PUBLISHED, or LOCKED?)
   = AUTHORIZATION DECISION (ALLOW / DENY)
```

---

## 7. Role-Based Visibility Levels

Visibility is set **per user, per project** (`ProjectAssignment.accessLevel`):

| Visibility Level | Content Accessible | Example Use Case |
| :--- | :--- | :--- |
| **Frontend-only** | Overview, Requirements, UI/UX Guidelines, Frontend Architecture, Design Assets | Frontend Developers, Screen Designers |
| **Backend-only** | Overview, Requirements, Backend Logic, Database Schema, API Catalog, QA Test Cases | Backend Developers, DBA, API Integrators |
| **Both** | Complete technical specification (Design + Backend + Database + APIs) | Full-stack Engineers, Team Leads, Dev Head |
| **Overview-only** | High-level status, progress KPIs, timeline, non-technical milestones | Accounts, BDE, Executive Stakeholders |
| **Full Access** | Complete content, audit trail, version compare, permission matrices, and security logs | Company Owner, Project Manager |

---

## 8. Multi-Tenant Architecture

### Platform Administration vs Tenant Isolation
- **Platform Scope**: `PlatformAdmin`, `PlatformAdminSession`, `PlatformAuditLog` operate at the global SaaS level (monitoring companies, plans, billing failures).
- **Tenant Scope**: Every business table (`projects`, `users`, `document_sections`, `tasks`, etc.) has a non-nullable `companyId` foreign key.
- **Strict Query Rule**: Every database query in the service layer must filter by `where: { id, companyId }` to ensure mathematical impossibility of cross-tenant data leaks.

---

## 9. SaaS Subscription, Plans, Quotas & Invoicing Engine

ProjectHub monetizes through a multi-tier SaaS model:
- **Models**: `Plan`, `Feature`, `PlanFeature`, `PlanLimit`, `Subscription`, `SubscriptionEvent`, `BillingCustomer`, `Invoice`, `InvoiceItem`, `Payment`, `BillingEvent`, `UsageCounter`, `UsageEvent`.
- **Feature Toggles**: Boolean switches (e.g., `AI_ASSISTANT_ENABLED`, `POSTMAN_EXPORT_ENABLED`).
- **Plan Limits**: Numeric quotas enforced via `quotaGuard` middleware:
  - `MAX_PROJECTS` (e.g. 5 on Starter, 50 on Pro, Unlimited on Enterprise)
  - `STORAGE_BYTES` (e.g. 5GB on Starter, 50GB on Pro)
  - `AI_MONTHLY_TOKENS` (e.g. 100k on Starter, 2M on Pro)
- **Payment Webhook Idempotency**: Stripe/Razorpay webhooks are recorded in `billing_events` with unique constraints on `[provider, providerEventId]` before applying balance or subscription shifts.

---

## 10. End-to-End Project Lifecycle & Detailed Phases

### Phase 1: Lead Intake (BDE)
- BDE enters client metadata, lead source, estimated budget, and scope summary.
- Lead is created in status `NEW`. Initial discovery calls/notes are logged in `lead_activities`.

### Phase 2: Quotation (Accounts)
- Accounts creates an itemized quotation (`quotation_items`) with unit pricing, taxes, and subtotal.
- **MANDATORY BUSINESS RULE**: Technical Study cannot start until Quotation status is `APPROVED`.

### Phase 3: Technical Study (Dev Head)
- Dev Head evaluates technical feasibility, identifies modules, defines stack requirements.
- Allocates key roles (`BACKEND_HEAD`, `FRONTEND_HEAD`, `QA_HEAD`, `TEAM_LEAD`) and initializes stage SLAs.

### Phase 4: Collaborative Documentation
- Master `ProjectDocument` initializes with role-scoped sections (`OVERVIEW`, `FRONTEND`, `BACKEND`, `API`, `DATABASE`, `QA`).
- Authors write draft versions, with optional LLM drafting assistance.

### Phase 5: Auto-Compilation
- When all required sections reach `APPROVED` status, the compilation engine auto-merges the latest version of every section into a single unified JSON tree in `document_versions.compiledContent`.

### Phase 6 & 7: Design Handoff & Completion
- Frontend/UI_UX sections are handed to the Design Head.
- Design Head assigns screens (`design_assignments`) to designers. Designers upload mockups to MinIO and link Figma prototypes.
- Design Head verifies and approves screen designs.

### Phase 8: Verification
- Dev Head and Team Lead audit the compiled specification against the quotation and technical criteria.

### Phase 9: Publish & Lock
- Authorized Manager/Dev Head publishes the document.
- **MANDATORY BUSINESS RULE**: Document and all child sections transition to `LOCKED`. Direct edits are forbidden.

### Phase 10: Execution
- Developers work from staging workspaces, pick tasks, raise queries on ambiguous specs, and flag conflicts.

### Phase 11: QA & Testing
- QA team executes test cases, logs reproducible defects, verifies fixes, and issues the `QASignoff`.

### Phase 12: Delivery & Customer POC
- Handbook is generated in PDF/Word. Read-only Customer POC link is generated with an approved snapshot.

---

## 11. Collaborative Documentation & Versioning Engine

- **Section Immutability**: Saving an edit always creates a new `DocumentSectionVersion`. History is never overwritten.
- **Submission & Review**: Contributors submit sections via `SectionSubmission`. Team Leads review and issue a `SectionReview` (`APPROVED` or `CHANGES_REQUESTED`).
- **Optimistic Locking**: Concurrent edits check the active version number. Stale submissions are rejected with `409 Conflict`.

---

## 12. AI Assistant Integration & Token Governance

- **Role Scoping**: The AI assistant only receives context from sections the user is authorized to view.
- **Actions**: `Draft`, `Expand`, `Clean`, `Summarize`, `Generate Tests`.
- **Accounting**: Every call logs prompt tokens, completion tokens, model name, and estimated cost in `ai_requests`.
- **Enforcement**: Company hourly and monthly token ceilings are verified before dispatching LLM requests.

---

## 13. Design Module & Screen Handoff

- **Screens as First-Class Entities**: Designs are partitioned into `DesignAssignment` deliverables with due dates.
- **Asset Uploads**: Images, SVGs, and wireframes are stored in MinIO (`assets-bucket`) and tracked in `design_assets`.
- **Prototype Linking**: Interactive Figma or Adobe XD URLs are versioned inside `design_versions`.
- **In-Line Feedback**: Design Head and Dev Head leave visual comments via `design_feedback`.

---

## 14. Verification, Publish, Lock & Post-Publish Edit Requests

### The Locking Rule
Upon publication, `project_documents.status = LOCKED` and `document_sections.isLocked = true`.

### Step 12: Post-Publish Edit Request Flow
1. Developer/TL requires a specification change.
2. Raises an `EditRequest` citing reason, business impact, and target section.
3. Manager / Dev Head reviews and approves.
4. The system temporarily unlocks the target section (`isLocked: false`).
5. A new section version is authored, reviewed, and approved.
6. The document is re-compiled and re-locked.

---

## 15. Junior Developer Workspace & Execution Engine

To prevent inexperienced developers from corrupting core codebases or specifications:
- **My Files**: Filtered view containing only the sections and files assigned to them.
- **Staging Area (`StagingItem`)**: A working buffer where junior developers submit completed deliverables for senior verification before integration.
- **Traceability**: Every task links back to its parent feature and originating specification section.

---

## 16. Query & Conflict Management

### Query Management
- Developers raise a `Query` directly against a specific `DocumentSection`.
- Routed to the section owner or Team Lead.
- Tracks age, resolution status, comments, and final response.

### Conflict Management
- Flagged when two parts of a specification or implementation disagree (e.g. Frontend expects phone auth, Backend implements email auth).
- Severity: `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`.
- Escalates directly to Dev Head / TL for an authoritative resolution note.

---

## 17. QA & Testing Engine

- **Traceability Matrix**: Every `TestCase` links to a `DocumentSection`.
- **Test Runs**: Test suites run against specific environments (`STAGING`, `PROD`).
- **Execution Evidence**: Screenshots, network logs, and HAR files are attached via `test_evidence`.
- **Defect Lifecycle**: `OPEN` ➡️ `ASSIGNED` ➡️ `IN_PROGRESS` ➡️ `FIXED` ➡️ `READY_FOR_RETEST` ➡️ `VERIFIED` ➡️ `CLOSED`.
- **QA Signoff**: Formal gatekeeper record (`qa_signoffs`) certifying that zero blocking defects remain.

---

## 18. API Toolkit & Postman Synchronization

- **API Catalog**: `ApiCollection` groups endpoints by version and microservice.
- **Endpoint Contracts**: Defines HTTP method, path, request JSON Schema, response JSON Schema, headers, and query parameters.
- **Sandbox Test Runs**: Live HTTP probe execution logging status code, latency in ms, and response body.
- **One-Click Postman Export**: Dynamically compiles database endpoint records into compliant Postman Collection v2.1 JSON.

---

## 19. Project Chat & Multi-Channel Notifications

- **Project Chat**: 1:1 project communication thread (`project_chats`) supporting threaded replies (`replyToId`), attachments, and system milestone notices.
- **Notification Pipeline**:
  - Event Trigger ➡️ Recipient Resolution ➡️ In-App Notification Record ➡️ Multi-channel Dispatch Worker (Email via SMTP/SES, Slack Webhook).

---

## 20. Customer-Facing POC Portal & Security

- **Zero-Login Public Access**: External clients access progress via a high-entropy, revocable token hash (`publicTokenHash`).
- **Approved Snapshot Only**: The portal displays only customer-safe data from published `poc_versions`.
- **Strict Data Exclusion**: Internal chat, developer queries, conflicts, credentials, and raw technical notes are **never** returned to the customer POC endpoint.
- **Auto-Refresh Cadence**: Snapshots auto-refresh on a 3-day or 7-day schedule, but **every refresh requires explicit Manager approval** before going live.
- **Audit Logging**: Every client view logs IP address, user-agent, and timestamp in `poc_access_logs`.

---

## 21. Auto-Generated Versioned Handbook

- Merges approved specifications, diagrams, API catalogs, and signoffs into a standardized document format.
- Stored as `handbook_versions`.
- Exportable to PDF, DOCX, and HTML via background worker.
- Respects audience visibility rules (Client Handbook vs Internal Handbook).

---

## 22. Employee Hierarchy Tree (Org Chart) & Monitoring Dashboards

### Visual Org Chart
- Self-referencing reporting tree: `User.managerId`.
- Owner sees full company tree; Managers and TLs see their sub-tree.
- Interactive node displays active projects, current workload, and direct reports.
- Supports employee reassignment (`UserReassignment`) with audit logging.

### Dashboard Scopes
- **Owner**: Company-wide KPI summary, all projects, managers, revenue, and active SLA blockers.
- **Manager**: Supervised projects, direct TLs, pending POC approvals, and edit requests.
- **Team Lead**: Assigned team members, sprint tasks, open queries, and document reviews.
- **Employee**: Assigned files, personal tasks, staging submissions, and deadline alerts.

---

## 23. SLA Clocks & Stage Monitoring

- Every project stage is tracked in `project_stage_slas`.
- Defines target hours (e.g. 48h for Study, 72h for Documentation).
- If the current time exceeds `dueAt` while unfinished, `breachedAt` is flagged, an event is logged, and an alert is broadcast to the dashboard.

---

## 24. Authentication, Sessions & Security Events

- **Password Hashing**: Bcrypt with salt rounds >= 12.
- **Session Tokens**: Short-lived JWT access tokens + rotating refresh tokens stored in `user_sessions` with Redis session validation.
- **Security Audit**: High-risk actions (password reset, account lock, session revocation, suspicious login) are logged in `security_events`.
- **Idempotency**: Critical state transitions use `IdempotencyKey` headers to guarantee zero duplicate charges or version creations.

---

## 25. Backend Layer Responsibilities & API Contract Standards

### Layer Architecture
```text
Fastify Route
  ↓
Authentication & Tenant Resolution (request.user, request.companyId)
  ↓
Input Validation (JSON Schema)
  ↓
Authorization Policy (Multi-factor RBAC Check)
  ↓
Controller Layer (HTTP Status & Response Formatting)
  ↓
Service Layer (Atomic Business Logic & Prisma Transactions)
  ↓
Repository / Prisma Client
  ↓
PostgreSQL Database
```

### Standard Response Envelope
```json
{
  "success": true,
  "requestId": "req_uuid",
  "message": "Operation completed successfully",
  "data": {}
}
```

---

## 26. Complete 26 Screen-by-Screen UI/UX Specification

The frontend React application consists of 26 dedicated screens:
1. `Login / Authentication`
2. `Forgot / Reset Password`
3. `Owner Dashboard`
4. `Manager Dashboard`
5. `Employee Dashboard`
6. `Project List`
7. `Project Creation / Lead Intake`
8. `Project Details`
9. `Quotation Workspace`
10. `Technical Study Workspace`
11. `Collaborative Documentation Editor`
12. `AI Assistant Modal / Panel`
13. `Design Workspace`
14. `QA & Testing Workspace`
15. `Junior Developer Workspace`
16. `Employee Hierarchy Tree (Org Chart)`
17. `Permissions Matrix`
18. `Notifications Center`
19. `Project Chat`
20. `Customer POC Portal (Public Subdomain)`
21. `POC Refresh Approval Screen`
22. `Generated Handbook Viewer`
23. `Post-Publish Edit Request Modal`
24. `API Toolkit Workspace`
25. `API Test Report Screen`
26. `Settings & Administration`

---

## 27. Event-Driven Flow, Audit Logging & Realtime Architecture

- **Single Source of Truth**: PostgreSQL is the transactional authority.
- **Audit Trails**: Every mutation logs to `audit_logs` (company-level) or `platform_audit_logs` (super-admin level) recording `actorId`, `action`, `oldValues`, `newValues`, IP address, and timestamp.
- **Realtime Gateway**: WebSockets authenticate users and join them strictly to authorized `project_{id}` rooms for chat and stage change alerts.

---

## 28. File Management & Object Storage Strategy

- High-performance MinIO S3 object storage with dual bucket separation:
  - `docs-bucket`: Private storage for handbooks, export PDFs, and signed quotations.
  - `assets-bucket`: Screen mockups, user avatars, task attachments, and QA screenshots.
- Direct-to-S3 uploads using expiring pre-signed PUT URLs.

---

## 29. Critical Business Rules, Idempotency & Edge Cases

1. **Quotation Gate**: Technical Study cannot start without an `APPROVED` quotation.
2. **Locking Rule**: Published documents cannot be edited directly; edits require an approved `EditRequest`.
3. **POC Isolation**: External customers never have internal login accounts or access to internal chat/queries/credentials.
4. **Manager POC Approval**: Customer POC auto-refreshes only go live after Manager review and approval.
5. **Audited Reassignment**: Moving an employee in the org chart re-evaluates reporting permissions and logs old/new managers.
6. **Optimistic Versioning**: Stale section submissions return `409 Conflict` to prevent overwrites.
7. **Idempotency Safeguard**: Critical publish and payment endpoints require `Idempotency-Key` headers.

---

## 30. Development Roadmap, Dependency Graph & Parallel Team Strategy

```mermaid
flowchart TD
    Phase0["Phase 0: Architecture Freeze"] --> Phase1["Phase 1: Foundation (DB & Config)"]
    Phase1 --> Phase2["Phase 2: Auth & Tenant Isolation"]
    Phase2 --> Phase3["Phase 3: RBAC & Org Hierarchy"]
    Phase3 --> Phase4["Phase 4: SaaS Billing & Quotas"]
    Phase3 --> Phase5["Phase 5: CRM & Projects"]
    Phase5 --> Phase6["Phase 6: Quotation Engine"]
    Phase6 --> Phase7["Phase 7: Technical Study"]
    Phase7 --> Phase8["Phase 8: Collaborative Documentation"]
    Phase8 --> Phase9["Phase 9: AI Assistant"]
    Phase8 --> Phase10["Phase 10: Design Module"]
    Phase10 --> Phase11["Phase 11: Verification & Lock"]
    Phase11 --> Phase12["Phase 12: Execution & Junior Workspace"]
    Phase12 --> Phase13["Phase 13: QA & Testing"]
    Phase11 --> Phase14["Phase 14: Customer POC & Handbook"]
```

### Parallel Development Allocation
- **Backend Developer 1**: Foundation, Auth, Multi-tenancy, RBAC, SaaS Billing & Plans.
- **Backend Developer 2**: CRM, Leads, Quotations, Project Lifecycle, Stage SLAs.
- **Backend Developer 3**: Collaborative Documentation, Section Versions, Compilation, Locking, Edit Requests.
- **Backend Developer 4**: Design Module, Junior Staging, Tasks, Queries, Conflicts, Project Chat.
- **Backend Developer 5**: QA Engine, API Toolkit, Customer POC Portal, Handbook Generator.

---

## 31. Testing Strategy & Acceptance Criteria

- **Unit Tests**: Business logic functions, tax calculations, quota evaluations.
- **Integration Tests**: Fastify route testing against test PostgreSQL instance via Prisma.
- **Multi-Tenant Security Tests**: Strict test ensuring Tenant A cannot access Tenant B resources.
- **State Machine Tests**: Verification that invalid stage transitions (e.g. INTAKE directly to EXECUTION) are rejected.
- **POC Leak Tests**: Automated assertions confirming that internal comments/chat are never present in customer POC API payloads.

---

## 32. Definition of Done (DoD) & Engineering Delivery Package

A feature is officially complete when:
1. Production code is written and adheres to Fastify / Prisma best practices.
2. Database schema migrations are verified and applied.
3. Multi-factor authorization checks are enforced server-side.
4. Audit logs and stage history are created upon mutation.
5. Unit and integration tests pass with >= 80% coverage.
6. Swagger / OpenAPI documentation is updated.
7. Postman collection is synchronized.
8. Error handling and loading states are defined for the frontend.
