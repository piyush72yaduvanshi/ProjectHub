# 🚀 Phase 6: Projects & Lifecycle SLAs Developer Guide

> **Step 3: Technical Study (Dev Head), 10 Stage State Machine, Visibility Scopes, SLA Clocks, and Breach Detection.**

---

## 1. Objectives & Scope

Phase 6 implements the central aggregate of ProjectHub:
- Dev Head technical scoping: Identifying modules and allocating frontend/backend/QA teams.
- Granular visibility scoping: Restricting member access to `FRONTEND_ONLY`, `BACKEND_ONLY`, `BOTH`, `OVERVIEW_ONLY`, or `FULL_ACCESS`.
- 10-Stage state machine: Authoritative state progression from `INTAKE` to `DELIVERED`.
- SLA clocks & breach detection: Measuring time-in-stage against target hours and surfacing overdue items as blockers.

---

## 2. The 10-Stage Progression Flow

```mermaid
stateDiagram-v2
    [*] --> INTAKE : BDE Creates Project
    INTAKE --> QUOTATION : Accounts Prepares Pricing
    QUOTATION --> STUDY : Quotation Approved
    STUDY --> DOCUMENTATION : Dev Head Completes Scoping
    DOCUMENTATION --> DESIGN : Spec Drafted
    DESIGN --> VERIFICATION : Screens Completed & Merged
    VERIFICATION --> PUBLISHED : Verification Audit Passed
    PUBLISHED --> EXECUTION : Document Locked & Team Dispatched
    EXECUTION --> QA : Development Features Implemented
    QA --> DELIVERED : QA Signoff Certified
    
    PUBLISHED --> DOCUMENTATION : Approved Post-Publish Edit Request
```

---

## 3. Atomic Stage Transition Service

```javascript
// src/services/project/stageTransition.service.js
import { prisma } from '../../config/prisma.js';

export async function advanceProjectStage({
  companyId,
  projectId,
  toStage,
  actorUserId,
  reason
}) {
  return await prisma.$transaction(async (tx) => {
    const project = await tx.project.findFirstOrThrow({
      where: { id: projectId, companyId }
    });

    const fromStage = project.stage;
    const now = new Date();

    // 1. Complete Current Stage SLA
    const currentSla = await tx.projectStageSla.findUnique({
      where: { projectId_stage: { projectId, stage: fromStage } }
    });

    if (currentSla && !currentSla.completedAt) {
      const isBreached = currentSla.dueAt && now > currentSla.dueAt;
      await tx.projectStageSla.update({
        where: { id: currentSla.id },
        data: {
          completedAt: now,
          breachedAt: isBreached ? currentSla.dueAt : null
        }
      });
    }

    // 2. Start Next Stage SLA Clock
    const nextSla = await tx.projectStageSla.findUnique({
      where: { projectId_stage: { projectId, stage: toStage } }
    });

    if (nextSla) {
      await tx.projectStageSla.update({
        where: { id: nextSla.id },
        data: {
          startedAt: now,
          dueAt: new Date(now.getTime() + nextSla.targetHours * 3600000)
        }
      });
    }

    // 3. Update Project Stage
    const updatedProject = await tx.project.update({
      where: { id: projectId },
      data: { stage: toStage }
    });

    // 4. Log Stage History
    await tx.projectStageHistory.create({
      data: {
        companyId,
        projectId,
        fromStage,
        toStage,
        changedById: actorUserId,
        reason
      }
    });

    // 5. Emit Project Event
    await tx.projectEvent.create({
      data: {
        companyId,
        projectId,
        actorId: actorUserId,
        eventType: 'STAGE_CHANGED',
        title: `Project stage moved to ${toStage}`,
        description: reason || `Transitioned from ${fromStage} to ${toStage}`
      }
    });

    return updatedProject;
  });
}
```

---

## 4. SLA Breach Cron / Background Worker

```javascript
// src/workers/slaMonitoring.worker.js
import { prisma } from '../config/prisma.js';

export async function detectSlaBreaches() {
  const now = new Date();

  // Find running stage SLAs that passed due date without being marked breached
  const overdueSlas = await prisma.projectStageSla.findMany({
    where: {
      completedAt: null,
      breachedAt: null,
      dueAt: { lt: now }
    },
    include: { project: true }
  });

  for (const sla of overdueSlas) {
    await prisma.$transaction(async (tx) => {
      // Mark breached
      await tx.projectStageSla.update({
        where: { id: sla.id },
        data: { breachedAt: now }
      });

      // Emit Blocker Event
      await tx.projectEvent.create({
        data: {
          companyId: sla.companyId,
          projectId: sla.projectId,
          eventType: 'SLA_BREACH',
          title: `SLA Breached for Stage ${sla.stage}`,
          description: `Stage ${sla.stage} exceeded target deadline.`
        }
      });
    });
  }
}
```
