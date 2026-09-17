# 💼 Client & Lead Management Architecture

> Technical guide to Lead Intake (BDE), Client CRM, Quotations (Accounts), and Lead-to-Project Conversion in ProjectHub.

---

## 📋 Table of Contents

1. [Workflow & Infographic Mapping](#workflow--infographic-mapping)
2. [Domain Models & Schema](#domain-models--schema)
   - [Client & ClientContact](#1-client--clientcontact-models)
   - [Lead & LeadActivity](#2-lead--leadactivity-models)
   - [Quotation & QuotationItem](#3-quotation--quotationitem-models)
3. [Lifecycle State Machines](#lifecycle-state-machines)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: Step 1 - BDE Lead Intake & Activity Logging](#example-1-step-1---bde-lead-intake--activity-logging)
   - [Example 2: Step 2 - Accounts Itemized Quotation Creation](#example-2-step-2---accounts-itemized-quotation-creation)
   - [Example 3: Quotation Approval & Revision Workflow](#example-3-quotation-approval--revision-workflow)
   - [Example 4: Atomic Conversion: Lead + Quotation ➡️ Project (Stage: STUDY)](#example-4-atomic-conversion-lead--quotation-️-project-stage-study)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🎯 Workflow & Infographic Mapping

In ProjectHub's 12-Step Lifecycle, **Clients, Leads, and Quotations** drive the initial commercial phases:
- **Step 1: Lead Intake (BDE)**: Business Development Executive captures prospective client details, registers the lead, logs sales touchpoints (`LeadActivity`), and schedules follow-ups.
- **Step 2: Quotation (Accounts)**: Accounts department drafts an itemized cost estimate (`Quotation` + `QuotationItem`), submits it for management/client approval, and tracks validity.
- **Conversion to Project (Dev Head handoff)**: Once the quotation is approved, the lead is marked `CONVERTED` and a `Project` is atomically created in stage `STUDY` for technical scoping.

```mermaid
flowchart LR
    BDE[BDE: Lead Intake] -->|Creates| Lead[Lead & Client]
    Lead -->|Touchpoints Logged| LA[LeadActivity]
    Lead -->|Accounts Handoff| Quot[Quotation & Items]
    Quot -->|Accounts Submits| QA[Manager / Client Approval]
    QA -->|Approved| Conv[Convert to Project]
    Conv -->|Stage: STUDY| DevHead[Dev Head: Technical Study]
```

---

## 🏛️ Domain Models & Schema

### 1. Client & ClientContact Models

**Purpose:** Master CRM account entity and individual corporate stakeholder contacts.

```prisma
model Client {
  id          String   @id @default(uuid()) @db.Uuid
  companyId   String   @db.Uuid
  name        String
  companyName String?
  email       String?
  phone       String?
  address     String?
  city        String?
  state       String?
  country     String?
  website     String?
  notes       String?
  status      String   @default("ACTIVE")
  createdById String   @db.Uuid
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  deletedAt   DateTime?

  createdBy   User     @relation("ClientCreator", fields: [createdById], references: [id])
  company     Company  @relation(fields: [companyId], references: [id])

  contacts    ClientContact[]
  projects    Project[]
  leads       Lead[]
  quotations  Quotation[]

  @@index([companyId])
  @@index([companyId, name])
  @@map("clients")
}

model ClientContact {
  id          String   @id @default(uuid()) @db.Uuid
  companyId   String   @db.Uuid
  clientId    String   @db.Uuid
  name        String
  email       String?
  phone       String?
  designation String?
  isPrimary   Boolean  @default(false)
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  company     Company  @relation(fields: [companyId], references: [id])
  client      Client   @relation(fields: [clientId], references: [id], onDelete: Cascade)

  @@index([companyId])
  @@index([clientId])
  @@map("client_contacts")
}
```

---

### 2. Lead & LeadActivity Models

**Purpose:** Sales pipeline tracking by BDEs with chronological activity logs.

```prisma
model Lead {
  id                String     @id @default(uuid()) @db.Uuid
  companyId         String     @db.Uuid
  clientId          String?    @db.Uuid
  title             String
  source            String?    // "LINKEDIN", "WEBSITE", "REFERRAL", "COLD_CALL"
  description       String?
  status            LeadStatus @default(NEW)
  estimatedValue    Decimal?   @db.Decimal(14, 2)
  currency          String     @default("INR")
  assignedToId      String?    @db.Uuid // Assigned BDE
  createdById       String     @db.Uuid
  expectedCloseDate DateTime?
  convertedAt       DateTime?
  lostAt            DateTime?
  lostReason        String?
  createdAt         DateTime   @default(now())
  updatedAt         DateTime   @updatedAt
  deletedAt         DateTime?

  company           Company    @relation(fields: [companyId], references: [id])
  client            Client?    @relation(fields: [clientId], references: [id])
  assignedTo        User?      @relation("LeadAssignee", fields: [assignedToId], references: [id])
  createdBy         User       @relation("LeadCreator", fields: [createdById], references: [id])
  activities        LeadActivity[]
  projects          Project[]

  @@index([companyId])
  @@index([companyId, status])
  @@index([companyId, assignedToId])
  @@index([clientId])
  @@map("leads")
}

model LeadActivity {
  id           String           @id @default(uuid()) @db.Uuid
  companyId    String           @db.Uuid
  leadId       String           @db.Uuid
  activityType LeadActivityType
  subject      String?
  notes        String?
  activityAt   DateTime         @default(now())
  createdById  String           @db.Uuid
  createdAt    DateTime         @default(now())
  updatedAt    DateTime         @updatedAt

  company      Company          @relation(fields: [companyId], references: [id])
  lead         Lead             @relation(fields: [leadId], references: [id], onDelete: Cascade)
  createdBy    User             @relation("LeadActivityActor", fields: [createdById], references: [id])

  @@index([companyId])
  @@index([leadId, activityAt])
  @@map("lead_activities")
}

enum LeadStatus {
  NEW
  CONTACTED
  QUALIFIED
  PROPOSAL
  WON
  LOST
  CONVERTED
}

enum LeadActivityType {
  NOTE
  CALL
  EMAIL
  MEETING
  STATUS_CHANGE
  FOLLOW_UP
}
```

---

### 3. Quotation & QuotationItem Models

**Purpose:** Commercial scope and cost breakdown prepared by Accounts before project kickoff.

```prisma
model Quotation {
  id              String          @id @default(uuid()) @db.Uuid
  companyId       String          @db.Uuid
  clientId        String          @db.Uuid
  quotationNo     String          // e.g. "QT-2026-0042"
  status          QuotationStatus @default(DRAFT)
  title           String?
  description     String?
  subtotal        Decimal         @db.Decimal(14, 2)
  tax             Decimal         @default(0) @db.Decimal(14, 2)
  total           Decimal         @db.Decimal(14, 2)
  currency        String          @default("INR")
  validUntil      DateTime?
  preparedById    String          @db.Uuid
  approvedById    String?         @db.Uuid
  preparedAt      DateTime        @default(now())
  approvedAt      DateTime?
  rejectedAt      DateTime?
  rejectionReason String?
  metadata        Json?
  createdAt       DateTime        @default(now())
  updatedAt       DateTime        @updatedAt

  company         Company         @relation(fields: [companyId], references: [id], onDelete: Cascade)
  client          Client          @relation(fields: [clientId], references: [id], onDelete: Cascade)
  preparedBy      User            @relation("QuotationPreparedBy", fields: [preparedById], references: [id])
  approvedBy      User?           @relation("QuotationApprovedBy", fields: [approvedById], references: [id], onDelete: SetNull)
  items           QuotationItem[]

  @@unique([companyId, quotationNo])
  @@index([companyId, status])
  @@index([clientId])
  @@index([preparedById])
  @@index([approvedById])
  @@map("quotations")
}

model QuotationItem {
  id          String   @id @default(uuid()) @db.Uuid
  quotationId String   @db.Uuid
  lineNumber  Int
  description String
  quantity    Decimal  @db.Decimal(12, 2)
  unitPrice   Decimal  @db.Decimal(14, 2)
  amount      Decimal  @db.Decimal(14, 2)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  quotation   Quotation @relation(fields: [quotationId], references: [id], onDelete: Cascade)

  @@index([quotationId])
  @@map("quotation_items")
}

enum QuotationStatus {
  DRAFT
  SUBMITTED
  APPROVED
  REJECTED
  REVISED
}
```

---

## 🔄 Lifecycle State Machines

### Lead Status Transitions
```mermaid
stateDiagram-v2
    [*] --> NEW : BDE Creates Lead
    NEW --> CONTACTED : Initial Email / Call Logged
    CONTACTED --> QUALIFIED : Requirements Confirmed
    QUALIFIED --> PROPOSAL : Quotation Attached
    PROPOSAL --> WON : Client Accepts Scope
    PROPOSAL --> LOST : Client Declines / Competitor Chosen
    WON --> CONVERTED : Project Created
    CONVERTED --> [*]
    LOST --> [*]
```

---

## 💻 Backend Implementation Examples

### Example 1: Step 1 - BDE Lead Intake & Activity Logging

```javascript
// src/services/crm/lead.service.js
import { prisma } from '../../config/prisma.js';

export async function createLeadWithInitialActivity({
  companyId,
  bdeUserId,
  clientData,
  leadData
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Find or create Client
    let client = null;
    if (clientData) {
      client = await tx.client.create({
        data: {
          companyId,
          name: clientData.name,
          companyName: clientData.companyName,
          email: clientData.email,
          phone: clientData.phone,
          createdById: bdeUserId,
          contacts: clientData.primaryContact ? {
            create: {
              companyId,
              name: clientData.primaryContact.name,
              email: clientData.primaryContact.email,
              phone: clientData.primaryContact.phone,
              isPrimary: true
            }
          } : undefined
        }
      });
    }

    // 2. Create Lead
    const lead = await tx.lead.create({
      data: {
        companyId,
        clientId: client?.id || null,
        title: leadData.title,
        source: leadData.source || 'WEBSITE',
        description: leadData.description,
        estimatedValue: leadData.estimatedValue,
        currency: leadData.currency || 'INR',
        status: 'NEW',
        assignedToId: bdeUserId,
        createdById: bdeUserId,
        expectedCloseDate: leadData.expectedCloseDate,
        activities: {
          create: {
            companyId,
            activityType: 'NOTE',
            subject: 'Lead Created',
            notes: `Initial lead registered by BDE. Estimated value: ₹${leadData.estimatedValue || 0}`,
            createdById: bdeUserId
          }
        }
      },
      include: {
        client: { include: { contacts: true } },
        activities: true
      }
    });

    return lead;
  });
}
```

---

### Example 2: Step 2 - Accounts Itemized Quotation Creation

```javascript
// src/services/crm/quotation.service.js
import { prisma } from '../../config/prisma.js';

export async function createQuotationForLead({
  companyId,
  clientId,
  leadId,
  accountsUserId,
  title,
  items,
  taxRate = 0.18 // 18% GST
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Calculate line amounts and totals
    let subtotal = 0;
    const formattedItems = items.map((item, index) => {
      const amount = Number(item.quantity) * Number(item.unitPrice);
      subtotal += amount;
      return {
        lineNumber: index + 1,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        amount
      };
    });

    const tax = subtotal * taxRate;
    const total = subtotal + tax;

    // Generate unique Quotation Number
    const count = await tx.quotation.count({ where: { companyId } });
    const quotationNo = `QT-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

    // 2. Create Quotation
    const quotation = await tx.quotation.create({
      data: {
        companyId,
        clientId,
        quotationNo,
        title,
        status: 'DRAFT',
        subtotal,
        tax,
        total,
        currency: 'INR',
        validUntil: new Date(Date.now() + 30 * 86400000), // 30 days validity
        preparedById: accountsUserId,
        items: {
          create: formattedItems
        }
      },
      include: { items: true }
    });

    // 3. Update Lead status to PROPOSAL
    if (leadId) {
      await tx.lead.update({
        where: { id: leadId },
        data: { status: 'PROPOSAL' }
      });

      await tx.leadActivity.create({
        data: {
          companyId,
          leadId,
          activityType: 'STATUS_CHANGE',
          subject: `Quotation ${quotationNo} Generated`,
          notes: `Quotation of ₹${total.toFixed(2)} prepared by Accounts.`,
          createdById: accountsUserId
        }
      });
    }

    return quotation;
  });
}
```

---

### Example 3: Quotation Approval & Revision Workflow

```javascript
// src/services/crm/quotationApproval.service.js
import { prisma } from '../../config/prisma.js';

export async function approveQuotation({ quotationId, managerUserId }) {
  return await prisma.quotation.update({
    where: { id: quotationId },
    data: {
      status: 'APPROVED',
      approvedById: managerUserId,
      approvedAt: new Date()
    }
  });
}

export async function rejectQuotation({ quotationId, managerUserId, reason }) {
  return await prisma.quotation.update({
    where: { id: quotationId },
    data: {
      status: 'REJECTED',
      approvedById: managerUserId,
      rejectedAt: new Date(),
      rejectionReason: reason
    }
  });
}
```

---

### Example 4: Atomic Conversion: Lead + Quotation ➡️ Project (Stage: STUDY)

```javascript
// src/services/crm/leadConversion.service.js
import { prisma } from '../../config/prisma.js';

export async function convertLeadToProject({
  companyId,
  leadId,
  quotationId,
  actorUserId,
  devHeadUserId,
  projectCode
}) {
  return await prisma.$transaction(async (tx) => {
    const lead = await tx.lead.findUniqueOrThrow({
      where: { id: leadId },
      include: { client: true }
    });

    if (lead.status === 'CONVERTED') {
      throw new Error('This lead has already been converted to a project');
    }

    // 1. Mark Lead as CONVERTED
    await tx.lead.update({
      where: { id: leadId },
      data: {
        status: 'CONVERTED',
        convertedAt: new Date()
      }
    });

    // 2. Create Project in STUDY stage (Step 3 Technical Study)
    const project = await tx.project.create({
      data: {
        companyId,
        clientId: lead.clientId,
        leadId: lead.id,
        code: projectCode,
        name: lead.title,
        description: lead.description,
        stage: 'STUDY', // Technical study
        status: 'ACTIVE',
        visibility: 'COMPANY',
        ownerId: devHeadUserId,
        createdById: actorUserId,
        members: {
          create: [
            {
              companyId,
              userId: devHeadUserId,
              access: 'ADMIN',
              isOwner: true
            }
          ]
        },
        assignments: {
          create: [
            {
              companyId,
              userId: devHeadUserId,
              type: 'DEV_HEAD',
              assignedById: actorUserId
            }
          ]
        },
        events: {
          create: {
            companyId,
            actorId: actorUserId,
            eventType: 'PROJECT_CONVERTED_FROM_LEAD',
            title: 'Project Initiated from Lead',
            description: `Lead "${lead.title}" converted with quotation ${quotationId || 'N/A'}`
          }
        }
      },
      include: { members: true, assignments: true }
    });

    // 3. Log activity on Lead
    await tx.leadActivity.create({
      data: {
        companyId,
        leadId,
        activityType: 'STATUS_CHANGE',
        subject: 'Lead Converted to Project',
        notes: `Project ${project.code} initiated under Dev Head review.`,
        createdById: actorUserId
      }
    });

    return project;
  });
}
```

---

## 📡 Frontend Integration Contract

### POST `/api/v1/crm/leads/:id/convert`
**Request Payload:**
```json
{
  "quotationId": "b1b2b3b4-5555-6666-7777-888888888888",
  "projectCode": "PRJ-2026-009",
  "devHeadUserId": "d1d2d3d4-9999-8888-7777-666666666666"
}
```

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "projectId": "f0e1d2c3-4444-5555-6666-777777777777",
    "code": "PRJ-2026-009",
    "name": "E-Commerce Mobile App",
    "stage": "STUDY",
    "status": "ACTIVE",
    "leadId": "a1a2a3a4-1111-2222-3333-444444444444",
    "owner": {
      "id": "d1d2d3d4-9999-8888-7777-666666666666",
      "role": "DEV_HEAD"
    }
  }
}
```
