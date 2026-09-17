# 💳 DIA-04: Multi-Tenant SaaS Billing & Quota Architecture

> **Super-Admin provisioning, Tenant isolation, Stripe/Razorpay webhook processing, and QuotaGuard middleware.**

---

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Tenant Admin
    actor Platform as Platform Super-Admin
    participant API as Fastify API
    participant QuotaMW as QuotaGuard Middleware
    participant DB as PostgreSQL
    participant PayGW as Stripe / Razorpay

    Note over Platform,DB: Tenant Company Provisioning
    Platform->>API: 1. POST /api/v1/platform/companies (Create Company + Assign Plan)
    API->>DB: Insert Company, Subscription (status: ACTIVE), Seed Initial Roles
    API-->>Platform: Company Provisioned with Tenant ID (companyId)

    Note over Admin,QuotaMW: Runtime API Request with Quota Check
    Admin->>API: 2. POST /api/v1/projects (Create New Project)
    API->>QuotaMW: Evaluate Company Quotas
    QuotaMW->>DB: Query UsageCounter vs PlanLimit (e.g. max_projects = 10, current = 9)
    alt Quota Exceeded (current >= max_projects)
        QuotaMW-->>Admin: 403 Forbidden ("PROJECT_QUOTA_EXCEEDED. Upgrade subscription.")
    else Quota Available (current < max_projects)
        QuotaMW->>API: Proceed to Controller
        API->>DB: Insert Project & Increment UsageCounter
        API-->>Admin: 201 Created (Project details)
    end

    Note over PayGW,DB: Webhook Idempotency & Plan Renewal
    PayGW->>API: 3. POST /api/v1/billing/webhook (invoice.paid event, event_id: evt_123)
    API->>DB: Check IdempotencyKey (key: "evt_123")
    alt Already Processed
        API-->>PayGW: 200 OK (Skip duplicate)
    else First Time Processing
        API->>DB: Insert IdempotencyKey (key: "evt_123", status: PROCESSING)
        API->>DB: Insert Invoice & Payment records
        API->>DB: Update Subscription (currentPeriodEnd += 30 days)
        API->>DB: Update IdempotencyKey (status: COMPLETED)
        API-->>PayGW: 200 OK
    end
```
