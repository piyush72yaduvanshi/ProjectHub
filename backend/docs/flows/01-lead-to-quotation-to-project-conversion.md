# 🌊 FLOW-01: Lead Intake ➡️ Quotation ➡️ Project Conversion

> **Step-by-step workflow converting raw prospective clients into approved, scoped projects.**

---

```mermaid
sequenceDiagram
    autonumber
    actor BDE as Business Dev Exec (BDE)
    actor Mgr as Sales / Accounts Manager
    actor Client as External Client
    participant API as Fastify API Gateway
    participant DB as PostgreSQL (Prisma ORM)

    Note over BDE,DB: Step 1: Lead Intake & Scope Capture
    BDE->>API: POST /api/v1/leads (clientName, email, budget, techStack, requirements)
    API->>DB: Insert Client & Lead (status: NEW)
    API-->>BDE: 201 Created (leadId: "lead_01")

    BDE->>API: PATCH /api/v1/leads/:id (status: QUALIFIED, notes: "Client confirmed scope")
    API->>DB: Update Lead status: QUALIFIED

    Note over BDE,DB: Step 2: Itemized Quotation Drafting
    BDE->>API: POST /api/v1/quotations (leadId: "lead_01", currency: "USD", validUntil: "2026-10-01")
    API->>DB: Insert Quotation (status: DRAFT)
    
    BDE->>API: POST /api/v1/quotations/:id/items (Add Item: "UI/UX Design", qty: 1, rate: 2500)
    BDE->>API: POST /api/v1/quotations/:id/items (Add Item: "Backend & API Dev", qty: 1, rate: 8000)
    BDE->>API: POST /api/v1/quotations/:id/items (Add Item: "QA & Automation", qty: 1, rate: 2000)
    API->>DB: Insert QuotationItems & Recalculate subtotal, tax, totalAmount

    Note over BDE,Mgr: Step 3: Manager Quotation Review
    BDE->>API: POST /api/v1/quotations/:id/submit (Submit for Approval)
    API->>DB: Update Quotation status: PENDING_APPROVAL
    API-->>Mgr: Notification: "Quotation #Q-2026-001 requires approval"

    alt Manager Requests Changes
        Mgr->>API: PATCH /api/v1/quotations/:id/reject (reason: "Discount too high")
        API->>DB: Update status: REJECTED
        API-->>BDE: Notification: Revise quotation
    else Manager Approves Quotation
        Mgr->>API: PATCH /api/v1/quotations/:id/approve
        API->>DB: Update status: APPROVED
    end

    Note over Client,API: Step 4: Client Acceptance
    Client-->>BDE: Signs contract / Pays deposit
    BDE->>API: PATCH /api/v1/quotations/:id/accept
    API->>DB: Update status: ACCEPTED

    Note over BDE,DB: Step 5: Atomic Conversion to Project
    BDE->>API: POST /api/v1/quotations/:id/convert-to-project
    API->>DB: prisma.$transaction([<br/>  Insert Project (stage: DRAFT, status: ACTIVE, companyId),<br/>  Insert ProjectMember (BDE as member),<br/>  Update Lead status: CONVERTED,<br/>  Insert ProjectStageHistory (stage: DRAFT),<br/>  Increment UsageCounter (metric: "active_projects")<br/>])
    API-->>BDE: 201 Created (projectId: "proj_01", stage: "DRAFT")
```
