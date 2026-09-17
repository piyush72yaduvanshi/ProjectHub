# 📚 ProjectHub Master Documentation Portal

> **Unified Project Documentation, Workflow & Monitoring Platform**  
> Complete technical, architectural, and database documentation suite for ProjectHub.

---

## 🧭 Master Navigation

### 1. 📘 Master Product & System Architecture Blueprint
- **[SYSTEM_DESIGN_AND_PRD.md](./SYSTEM_DESIGN_AND_PRD.md)**  
  *The core 75-section system design blueprint based on PRD v1.2, the Developer-Ready Specification Addendum, and the SaaS multi-tenancy & billing layer.*
  - Complete 12-Step Lifecycle (`Lead Intake` ➡️ `Quotation` ➡️ `Technical Study` ➡️ `Docs` ➡️ `Design` ➡️ `Verification` ➡️ `Publish & Lock` ➡️ `Execution` ➡️ `QA` ➡️ `Delivery`)
  - 8-Factor Authorization Model (`Role + Tenant + Project + Reporting Tree + Explicit Overrides + Section Owner + Action + Resource State`)
  - 5 Visibility Scopes (`Frontend-only`, `Backend-only`, `Both`, `Overview-only`, `Full Access`)
  - 26 Screen UI/UX Specification
  - Multi-Tenant & SaaS Billing Engine

---

### 2. 🗺️ Visual Architecture & Diagrams Portal (`docs/diagrams/`)
Dedicated visual diagrams covering system topology, state machines, and ERD architectures:
- **[diagrams/README.md](./diagrams/README.md)**: Master Visual Architecture & Diagrams Index
- **[DIA-01: System Architecture Topology](./diagrams/01-system-architecture.md)**: Full Fastify, PostgreSQL, Redis, MinIO, BullMQ, Next.js layout.
- **[DIA-02: 12-Step Lifecycle State Machine](./diagrams/02-project-lifecycle-state-machine.md)**: Complete project stage machine with verification gates.
- **[DIA-03: Master Database ERD](./diagrams/03-database-erd-master.md)**: 102 Prisma models domain architecture.
- **[DIA-04: Multi-Tenant SaaS Billing](./diagrams/04-multi-tenant-saas-billing.md)**: Provisioning, quotas, and webhook idempotency.
- **[DIA-05: 8-Factor RBAC Decision Tree](./diagrams/05-8-factor-rbac-decision-tree.md)**: Visual authorization evaluation tree.
- **[DIA-06: Collaborative Docs & Locking](./diagrams/06-documentation-workflow-and-locking.md)**: Authoring, compilation, locking, edit requests.
- **[DIA-07: Junior Workspace & Staging Buffer](./diagrams/07-junior-developer-workspace-flow.md)**: StagingItem buffer, senior merge, conflicts.
- **[DIA-08: QA Testing & Signoff Gate](./diagrams/08-qa-testing-and-signoff-gate.md)**: Test runs, evidence, defects, signoff gate.
- **[DIA-09: Customer POC Quarantine Architecture](./diagrams/09-customer-poc-quarantine-architecture.md)**: Security boundary & token hash access.

---

### 3. 🌊 Operational Flows & Workflows (`docs/flows/`)
Step-by-step sequential workflows showing interactions between actors, business logic, and database operations:
- **[flows/README.md](./flows/README.md)**: Master Workflows Index
- **[FLOW-01: Lead to Quotation to Project](./flows/01-lead-to-quotation-to-project-conversion.md)**: Lead capture ➡️ quotation approval ➡️ atomic project creation.
- **[FLOW-02: Technical Study & Scoping](./flows/02-technical-study-and-team-scoping.md)**: Feasibility, member assignments, milestone scoping.
- **[FLOW-03: Collaborative Documentation](./flows/03-collaborative-documentation-and-approval.md)**: Parallel drafting, AI assistance, auto-compilation, locking.
- **[FLOW-04: Design Handoff & Screens](./flows/04-design-handoff-and-screen-review.md)**: Screen splitting, Figma prototypes, MinIO asset uploads.
- **[FLOW-05: Task Execution & Staging Buffer](./flows/05-task-execution-and-staging-buffer.md)**: Junior buffer, senior review & merge.
- **[FLOW-06: QA Testing & Signoff Gate](./flows/06-qa-testing-and-signoff.md)**: Test execution, MinIO evidence, zero-defect signoff.
- **[FLOW-07: Customer POC & Handbook](./flows/07-customer-poc-and-handbook-generation.md)**: External public portal, auto-refresh approval, PDF generation.
- **[FLOW-08: User Onboarding & RBAC](./flows/08-user-onboarding-and-rbac.md)**: Company tenant provisioning, user invites, role matrix.

---

### 4. 🛠️ Phase-by-Phase Developer Implementation Guide (`docs/developer-guide/`)
Step-by-step engineering manuals for developers building the platform phase-by-phase:
- **[developer-guide/README.md](./developer-guide/README.md)**: Master developer guide index, phased dependency roadmap & golden architecture rules.
- **[Phase 1: Foundation & Infrastructure](./developer-guide/01-foundation-and-infrastructure.md)**
- **[Phase 2: Auth & Multi-Tenancy](./developer-guide/02-auth-and-multi-tenancy.md)**
- **[Phase 3: RBAC & Org Hierarchy](./developer-guide/03-rbac-and-org-hierarchy.md)**
- **[Phase 4: SaaS Billing & Quotas](./developer-guide/04-saas-billing-and-quotas.md)**
- **[Phase 5: CRM, Leads & Quotations](./developer-guide/05-crm-leads-and-quotations.md)**
- **[Phase 6: Projects & Lifecycle SLAs](./developer-guide/06-projects-and-lifecycle-slas.md)**
- **[Phase 7: Collaborative Documentation & AI](./developer-guide/07-collaborative-documentation.md)**
- **[Phase 8: Design Handoff & Assets](./developer-guide/08-design-handoff-and-assets.md)**
- **[Phase 9: Execution & Junior Workspace](./developer-guide/09-execution-and-junior-workspace.md)**
- **[Phase 10: QA Testing & API Toolkit](./developer-guide/10-qa-testing-and-api-toolkit.md)**
- **[Phase 11: Customer POC & Handbook](./developer-guide/11-customer-poc-and-handbook.md)**
- **[Phase 12: Realtime, Notifications & Dashboards](./developer-guide/12-realtime-notifications-and-dashboards.md)**

---

### 3. 🗄️ Database Architecture & Domain Modules (`docs/database/`)
Comprehensive guides for all **102 Prisma Models** and **72 Enums** with production Fastify + Prisma backend code examples:

| Module | Documentation Link | Key Entities Covered |
| :--- | :--- | :--- |
| **01** | [Platform & Multi-Tenancy](./database/01-platform-and-tenancy.md) | `PlatformAdmin`, `Company`, `User`, `Session`, `AuditLog`, `SecurityEvent` |
| **02** | [Subscription & Billing](./database/02-subscription-billing.md) | `Plan`, `PlanFeature`, `PlanLimit`, `Subscription`, `Invoice`, `Payment`, `UsageCounter` |
| **03** | [Organization & RBAC](./database/03-organization.md) | `Role`, `Permission`, `Department`, `Team`, `TeamMember`, `UserReassignment` |
| **04** | [Clients, Leads & Quotations](./database/04-clients-leads.md) | `Client`, `ClientContact`, `Lead`, `LeadActivity`, `Quotation`, `QuotationItem` |
| **05** | [Project Management & SLAs](./database/05-project-management.md) | `Project`, `ProjectMember`, `ProjectAssignment`, `ProjectStageHistory`, `ProjectStageSla` |
| **06** | [Collaborative Documentation](./database/06-document-management.md) | `ProjectDocument`, `DocumentVersion`, `DocumentSection`, `SectionSubmission`, `EditRequest` |
| **07** | [Design Management](./database/07-design-management.md) | `Design`, `DesignAssignment`, `DesignAsset`, `DesignVersion`, `DesignFeedback` |
| **08** | [Tasks & Execution Workflows](./database/08-tasks-workflows.md) | `Task`, `StagingItem`, `Query`, `Conflict`, `TaskHistory`, `TaskComment` |
| **09** | [Quality Assurance & Testing](./database/09-qa-testing.md) | `TestCase`, `TestRun`, `TestExecution`, `TestEvidence`, `Defect`, `QASignoff` |
| **10** | [API Toolkit & Postman](./database/10-api-management.md) | `ApiCollection`, `ApiEndpoint`, `ApiParameter`, `ApiTestRun`, `PostmanCollection` |
| **11** | [Communication & Notifications](./database/11-communication.md) | `ProjectChat`, `ChatMessage`, `Notification`, `NotificationDelivery` |
| **12** | [Customer POC & Handbooks](./database/12-poc-handbook.md) | `ProjectPoc`, `PocVersion`, `PocApproval`, `Handbook`, `HandbookExport` |
| **13** | [AI Writing Assistant](./database/13-ai-features.md) | `AIRequest`, `AIRateLimit`, LLM Token Accounting & Quota Guards |
| **14** | [File Storage & MinIO](./database/14-file-management.md) | `FileAsset`, `FileVersion`, Dual MinIO S3 Buckets & Pre-Signed URLs |

---

### 3. 🔄 End-to-End Lifecycle Flows (`docs/database/flows/`)
Step-by-step transaction walkthroughs with sequence diagrams and backend logic:
- **[User & Company Onboarding](./database/flows/user-onboarding.md)**: Company registration, tenant isolation, role seeding, trial subscription setup.
- **[Project Creation Flow](./database/flows/project-creation.md)**: Lead qualification ➡️ Quotation approval ➡️ Atomic project initiation with SLAs.
- **[Document Approval & Lock Flow](./database/flows/document-approval.md)**: Section authoring ➡️ TL review ➡️ Auto-compilation ➡️ Lock & Edit Requests.
- **[QA Testing & Signoff Flow](./database/flows/qa-testing.md)**: Test run execution ➡️ Defect auto-logging ➡️ Fix verification ➡️ Release signoff.

---

### 4. 📊 Visual Mermaid ERD Guides (`docs/database/diagrams/`)
Interactive Entity-Relationship diagrams:
- **[Complete ERD Overview](./database/diagrams/complete-erd.md)**: High-level macro architecture.
- **[Core Domain ERD](./database/diagrams/core-domain.md)**: Tenancy, Users, Roles, Permissions, Billing.
- **[Project Lifecycle ERD](./database/diagrams/project-lifecycle.md)**: Projects, Stages, Tasks, Queries, Conflicts, QA.
- **[Document & Design ERD](./database/diagrams/document-workflow.md)**: Documents, Sections, Versions, Designs, POC, Handbooks.

---

## ⚡ Quick Architecture Summary

```text
COMPANY (Tenant Isolation)
   ↓
USERS + ROLES + ORG TREE (Owner ➡️ Manager ➡️ TL ➡️ Devs)
   ↓
PROJECT (10 Formal Stages with Stage SLAs)
   ↓
QUOTATION (Accounts Itemized Costing)
   ↓
TECHNICAL STUDY (Dev Head Allocation)
   ↓
COLLABORATIVE DOCUMENT SECTIONS (Role-Scoped & AI-Assisted)
   ↓
AUTO-COMPILATION (Unified DocumentVersion)
   ↓
DESIGN HANDOFF & MERGE (Design Head ➡️ Designers)
   ↓
VERIFICATION ➡️ PUBLISH & LOCK (Strict Edit Request Governance)
   ↓
EXECUTION (Tasks, Staging Items, Queries, Conflicts, Chat)
   ↓
QA & TESTING (Test Cases, Runs, Defects, Signoff)
   ↓
DELIVERY (Customer POC Portal + Auto-Generated PDF Handbook)
```
