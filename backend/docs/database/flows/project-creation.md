# 🚀 Flow Guide: Project Creation & Technical Study Setup

> Step-by-step walkthrough of converting a qualified Lead and approved Quotation into an active Project under Dev Head management.

---

## 📋 Flow Sequence

```mermaid
sequenceDiagram
    autonumber
    actor BDE as BDE
    actor Acc as Accounts
    actor Mgr as Manager
    actor DH as Dev Head
    participant API as Fastify API
    participant DB as PostgreSQL

    BDE->>API: 1. Register Lead & Client Profile
    API->>DB: Insert Lead (status: NEW) & Client
    Acc->>API: 2. Prepare Itemized Quotation
    API->>DB: Insert Quotation & QuotationItem
    Mgr->>API: 3. Approve Quotation
    API->>DB: Update Quotation (status: APPROVED)
    API->>DB: Update Lead (status: WON)

    DH->>API: 4. POST /api/v1/projects (Convert to Project)
    Note over API,DB: Atomic Transaction
    API->>DB: Insert Project (stage: STUDY, status: ACTIVE)
    API->>DB: Insert ProjectChat (1:1 with project)
    API->>DB: Assign Dev Head, Team Lead & QA Head (ProjectAssignment)
    API->>DB: Seed 10-Stage SLAs (ProjectStageSla)
    API->>DB: Record Stage History (toStage: STUDY)
    API->>DB: Mark Lead CONVERTED
    Note over API,DB: Transaction Committed
    API-->>DH: Return Initialized Project Workspace
```

---

## 💻 Backend Code Walkthrough

```javascript
// src/services/flows/projectCreationFlow.service.js
import { prisma } from '../../config/prisma.js';

export async function executeProjectCreationFlow({
  companyId,
  leadId,
  quotationId,
  actorUserId,
  devHeadUserId,
  teamLeadUserId,
  qaHeadUserId,
  projectCode,
  projectName
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Verify lead and quotation
    const lead = await tx.lead.findUniqueOrThrow({ where: { id: leadId } });
    const quotation = await tx.quotation.findUniqueOrThrow({ where: { id: quotationId } });

    if (quotation.status !== 'APPROVED') {
      throw new Error('Cannot create project: Quotation is not approved yet.');
    }

    const now = new Date();

    // 2. Create Project
    const project = await tx.project.create({
      data: {
        companyId,
        clientId: lead.clientId,
        leadId: lead.id,
        code: projectCode,
        name: projectName,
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

    // 3. Assign Leadership Team
    const leadershipAssignments = [
      { userId: devHeadUserId, type: 'DEV_HEAD', access: 'ADMIN', accessLevel: 'FULL_ACCESS' },
      { userId: teamLeadUserId, type: 'TEAM_LEAD', access: 'EDIT', accessLevel: 'BOTH' },
      { userId: qaHeadUserId, type: 'QA_HEAD', access: 'EDIT', accessLevel: 'FULL_ACCESS' }
    ];

    for (const leadRole of leadershipAssignments) {
      if (!leadRole.userId) continue;

      await tx.projectMember.create({
        data: {
          companyId,
          projectId: project.id,
          userId: leadRole.userId,
          access: leadRole.access
        }
      });

      await tx.projectAssignment.create({
        data: {
          companyId,
          projectId: project.id,
          userId: leadRole.userId,
          assignedById: actorUserId,
          type: leadRole.type,
          accessLevel: leadRole.accessLevel
        }
      });
    }

    // 4. Configure Stage SLAs
    const defaultSlas = [
      { stage: 'STUDY', hours: 48 },
      { stage: 'DOCUMENTATION', hours: 72 },
      { stage: 'DESIGN', hours: 96 },
      { stage: 'EXECUTION', hours: 240 },
      { stage: 'QA', hours: 72 }
    ];

    for (const sla of defaultSlas) {
      const isInitial = sla.stage === 'STUDY';
      await tx.projectStageSla.create({
        data: {
          companyId,
          projectId: project.id,
          stage: sla.stage,
          targetHours: sla.hours,
          startedAt: isInitial ? now : null,
          dueAt: isInitial ? new Date(now.getTime() + sla.hours * 3600000) : null
        }
      });
    }

    // 5. Update Lead Status
    await tx.lead.update({
      where: { id: lead.id },
      data: { status: 'CONVERTED', convertedAt: now }
    });

    return project;
  });
}
```
