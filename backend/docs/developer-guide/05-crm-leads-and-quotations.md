# 💼 Phase 5: CRM, Leads & Quotations Developer Guide

> **Step 1: Lead Intake (BDE), Step 2: Quotation (Accounts), Itemized Pricing, Quotation Approvals, and Lead-to-Project Conversion.**

---

## 1. Objectives & Scope

Phase 5 implements the commercial initiation pipeline:
- BDE lead registration and communication touchpoint tracking (`lead_activities`).
- Accounts itemized quotation preparation (`quotation_items`) with subtotal, taxes, and total.
- Quotation review state machine (`DRAFT` ➡️ `SUBMITTED` ➡️ `APPROVED` / `REJECTED`).
- **MANDATORY BUSINESS RULE**: Technical Study cannot start until a quotation is `APPROVED`.
- Atomic conversion: Transitioning lead and approved quotation into an active Project in stage `STUDY`.

---

## 2. Commercial State Machine & Conversion Flow

```mermaid
sequenceDiagram
    autonumber
    actor BDE as BDE User
    actor Accounts as Accounts User
    actor Manager as Manager / Approver
    participant API as Fastify API
    participant DB as PostgreSQL

    BDE->>API: 1. POST /api/v1/crm/leads (Capture Lead + Client)
    API->>DB: Insert Client & Lead (status: NEW)
    
    Accounts->>API: 2. POST /api/v1/crm/quotations (Attach Itemized Quotation)
    API->>DB: Insert Quotation & Items (status: DRAFT)
    Accounts->>API: 3. POST /api/v1/crm/quotations/:id/submit
    API->>DB: Update Quotation (status: SUBMITTED)
    API->>DB: Update Lead (status: PROPOSAL)

    Manager->>API: 4. PATCH /api/v1/crm/quotations/:id/approve
    API->>DB: Update Quotation (status: APPROVED, approvedAt: now)
    API->>DB: Update Lead (status: WON)

    Note over BDE,Manager: Quotation Finalized -> Technical Study Unlocked
    Manager->>API: 5. POST /api/v1/crm/leads/:id/convert (Convert to Project)
    Note over API,DB: Atomic Prisma Transaction
    API->>DB: 1. Update Lead (status: CONVERTED)
    API->>DB: 2. Insert Project (stage: STUDY, status: ACTIVE)
    API->>DB: 3. Create ProjectChat & Initial SLAs
    Note over API,DB: Transaction Committed
    API-->>Manager: Return Initialized Project Workspace
```

---

## 3. Atomic Lead Conversion Service

```javascript
// src/services/crm/conversion.service.js
import { prisma } from '../../config/prisma.js';

export async function convertLeadToActiveProject({
  companyId,
  leadId,
  quotationId,
  actorUserId,
  devHeadUserId,
  projectCode,
  projectName
}) {
  return await prisma.$transaction(async (tx) => {
    // Step 1: Verify Lead and Quotation
    const lead = await tx.lead.findFirstOrThrow({
      where: { id: leadId, companyId }
    });

    const quotation = await tx.quotation.findFirstOrThrow({
      where: { id: quotationId, companyId }
    });

    if (quotation.status !== 'APPROVED') {
      throw new Error('Technical study cannot begin: Quotation is not approved.');
    }

    if (lead.status === 'CONVERTED') {
      throw new Error('Lead has already been converted to a project.');
    }

    const now = new Date();

    // Step 2: Create Project in stage STUDY
    const project = await tx.project.create({
      data: {
        companyId,
        clientId: lead.clientId,
        leadId: lead.id,
        code: projectCode,
        name: projectName || lead.title,
        description: lead.description,
        stage: 'STUDY', // Technical Study
        status: 'ACTIVE',
        visibility: 'COMPANY',
        ownerId: devHeadUserId,
        createdById: actorUserId,
        startDate: now,
        projectChat: {
          create: { companyId }
        }
      }
    });

    // Step 3: Assign Dev Head with ADMIN Project Access
    await tx.projectMember.create({
      data: {
        companyId,
        projectId: project.id,
        userId: devHeadUserId,
        access: 'ADMIN'
      }
    });

    await tx.projectAssignment.create({
      data: {
        companyId,
        projectId: project.id,
        userId: devHeadUserId,
        assignedById: actorUserId,
        type: 'DEV_HEAD',
        accessLevel: 'FULL_ACCESS'
      }
    });

    // Step 4: Configure Initial Stage SLA for STUDY (48 Hours)
    await tx.projectStageSla.create({
      data: {
        companyId,
        projectId: project.id,
        stage: 'STUDY',
        targetHours: 48,
        startedAt: now,
        dueAt: new Date(now.getTime() + 48 * 3600000)
      }
    });

    // Step 5: Mark Lead CONVERTED
    await tx.lead.update({
      where: { id: lead.id },
      data: { status: 'CONVERTED', convertedAt: now }
    });

    return project;
  });
}
```
