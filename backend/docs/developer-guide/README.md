# 🛠️ ProjectHub Developer Implementation Guide

> **Phase-by-Phase Engineering Playbook for Backend & Frontend Developers**  
> Baseline: PRD v1.2, Master System Design Blueprint, and SaaS Multi-Tenancy Architecture.

---

## 🎯 Overview

Welcome to the **ProjectHub Developer Guide**. This directory contains step-by-step engineering manuals designed for developers building the platform. 

Instead of treating ProjectHub as isolated CRUD endpoints, this guide follows the **phased dependency graph**—explaining the exact architecture, sequence diagrams, Prisma transactions, multi-factor authorization checks, Fastify routing patterns, and frontend integration contracts for each phase.

---

## 🗺️ Phased Development Roadmap

```mermaid
flowchart TD
    P1["Phase 1: Foundation & Infrastructure"] --> P2["Phase 2: Auth & Multi-Tenancy"]
    P2 --> P3["Phase 3: RBAC & Org Hierarchy Tree"]
    P3 --> P4["Phase 4: SaaS Subscription, Billing & Quotas"]
    P3 --> P5["Phase 5: CRM, Leads & Quotation Engine"]
    P5 --> P6["Phase 6: Project Management & Lifecycle SLAs"]
    P6 --> P7["Phase 7: Collaborative Documentation & AI Engine"]
    P7 --> P8["Phase 8: Design Module & Asset Workflow"]
    P8 --> P9["Phase 9: Execution Engine & Junior Workspace"]
    P9 --> P10["Phase 10: QA Testing & API Toolkit"]
    P7 --> P11["Phase 11: Customer POC Portal & Handbook"]
    P9 --> P12["Phase 12: Realtime Chat, Notifications & Dashboards"]
```

---

## 🧭 Visual Diagrams & Workflows Companion
Developers should refer to these visual companions alongside each phase:
- 🗺️ **[System Architecture & Master Diagrams Portal](../diagrams/README.md)**: 9 comprehensive visual diagrams (System topology, 12-stage lifecycle state machine, ERD, 8-factor RBAC tree, QA gate, POC quarantine).
- 🌊 **[Operational Workflows & Execution Flows](../flows/README.md)**: 8 detailed step-by-step sequence workflows (Lead conversion, technical study, collaborative docs, staging buffer, QA signoff, customer POC).

---

## 📚 Phase Guides Directory

| Phase | Guide Document | Focus Areas | Key Deliverables |
| :--- | :--- | :--- | :--- |
| **01** | [01-foundation-and-infrastructure.md](./01-foundation-and-infrastructure.md) | Fastify, Prisma, Redis, MinIO, Docker | Error handling, response envelopes, health checks |
| **02** | [02-auth-and-multi-tenancy.md](./02-auth-and-multi-tenancy.md) | Tenant Isolation, JWT, Refresh Tokens | Login, sessions, company onboarding, security logs |
| **03** | [03-rbac-and-org-hierarchy.md](./03-rbac-and-org-hierarchy.md) | 8-Factor Policy Matrix, Org Tree | Roles, permissions, departments, teams, reassignments |
| **04** | [04-saas-billing-and-quotas.md](./04-saas-billing-and-quotas.md) | Plans, Limits, QuotaGuard, Webhooks | Stripe/Razorpay webhooks, usage counters, invoices |
| **05** | [05-crm-leads-and-quotations.md](./05-crm-leads-and-quotations.md) | Step 1 & 2: BDE Intake & Accounts | Client CRM, itemized quotations, atomic conversion |
| **06** | [06-projects-and-lifecycle-slas.md](./06-projects-and-lifecycle-slas.md) | Step 3: Technical Study & 10 Stages | Dev Head allocation, stage transitions, SLA clocks |
| **07** | [07-collaborative-documentation.md](./07-collaborative-documentation.md) | Step 4, 5, 8, 9, 12: Documentation | AI assistant, section versions, auto-merge, locking |
| **08** | [08-design-handoff-and-assets.md](./08-design-handoff-and-assets.md) | Step 6 & 7: Design Screen Handoff | Design assignments, MinIO mockups, Figma links |
| **09** | [09-execution-and-junior-workspace.md](./09-execution-and-junior-workspace.md) | Step 10: Execution & Staging | Tasks, subtasks, junior staging buffer, queries, conflicts |
| **10** | [10-qa-testing-and-api-toolkit.md](./10-qa-testing-and-api-toolkit.md) | QA Testing Suites & API Catalog | Test runs, defects, evidence, QA signoff, Postman sync |
| **11** | [11-customer-poc-and-handbook.md](./11-customer-poc-and-handbook.md) | Step 11: Customer POC & Handbook | Token hashes, auto-refresh approval, PDF handbook export |
| **12** | [12-realtime-notifications-and-dashboards.md](./12-realtime-notifications-and-dashboards.md) | WebSockets, Alerts & Dashboards | Project chat rooms, in-app alerts, role dashboards |

---

## 📐 Golden Architecture Rules for Every Developer

1. **Never Bypass Tenant Isolation**:
   Every database operation against tenant resources must include `companyId` in the `where` clause:
   ```javascript
   // ❌ WRONG (Vulnerable to cross-tenant leak)
   await prisma.project.findUnique({ where: { id } });

   // ✅ CORRECT (Strict multi-tenant security)
   await prisma.project.findFirst({ where: { id, companyId: request.companyId } });
   ```

2. **Authorization is an 8-Factor Check**:
   Frontend hiding a button is only UX. The backend service MUST check:
   $$\text{Role} + \text{Tenant} + \text{Project} + \text{Hierarchy} + \text{Permission Overrides} + \text{Section Ownership} + \text{Action} + \text{State}$$

3. **Never Mutate History Silently**:
   Specification sections, design screens, and handbook releases use **version append-only** models. Restoring or updating creates a new version with an audit trail.

4. **Technical Study Requires Finalized Quotation**:
   A project cannot transition into `STUDY` or `DOCUMENTATION` without an `APPROVED` quotation.

5. **Published Documents Are Strictly Locked**:
   Direct editing of published specifications is impossible. Any change must pass through the `EditRequest` workflow approved by Manager / Dev Head.
