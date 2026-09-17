# 🛠️ Phase 9: Execution & Junior Workspace Developer Guide

> **Step 10: Executions, Task Hierarchies, Junior Developer Workspace, Staging Buffers, Technical Queries, and Conflict Resolution.**

---

## 1. Objectives & Scope

Phase 9 establishes the development execution engine:
- Task decomposition: Tasks partitioned directly from `DocumentSection` specifications with subtasks (`parentTaskId`).
- Junior Developer Workspace: An isolated working environment featuring `My Files`, `Staging`, `Queries`, `Feedback`, `Conflict Flags`, and `Project Chat`.
- Junior developer staging review: Junior developers cannot commit code/files directly; they submit to `StagingItem` for Senior/TL approval.
- Developer queries & conflicts: Structured communication channels for specification clarification (`Query`) and architectural mismatch escalation (`Conflict`).

---

## 2. Junior Workspace & Execution Flow

```mermaid
flowchart TD
    PublishedSpec[Published Specification] --> Task[Task & Subtasks Created]
    Task --> AssignSenior[Senior Developer]
    Task --> AssignJunior[Junior Developer]

    AssignSenior --> DirectExec[Direct Execution & PR Review]
    
    AssignJunior --> Work[Works in Junior Workspace: My Files]
    Work --> Stage[Submits to StagingItem Buffer]
    Stage --> TLReview{TL / Senior Dev Review}
    TLReview -- Rejected --> Fix[Fixes Deliverable]
    Fix --> Stage
    TLReview -- Approved --> Merged[Deliverable Approved]

    Work --> NeedHelp{Ambiguous Spec?}
    NeedHelp -- Yes --> RaiseQ[Raise Query against Section]
    RaiseQ --> TLAnswer[TL Answers & Resolves Query]

    Work --> SpecMismatch{FE vs BE Discrepancy?}
    SpecMismatch -- Yes --> RaiseC[Raise Conflict Flag]
    RaiseC --> DevHeadDecision[Dev Head Resolves Conflict]
```

---

## 3. Junior Developer Staging Buffer Service

```javascript
// src/services/workflow/juniorStaging.service.js
import { prisma } from '../../config/prisma.js';

// Junior dev stages a file/code deliverable
export async function submitToStaging({
  companyId,
  projectId,
  juniorUserId,
  fileId,
  title,
  description
}) {
  return await prisma.stagingItem.create({
    data: {
      companyId,
      projectId,
      userId: juniorUserId,
      fileId,
      title,
      description,
      status: 'SUBMITTED',
      submittedAt: new Date()
    }
  });
}

// Senior Dev / Team Lead verifies staging item
export async function reviewStagingDeliverable({
  stagingItemId,
  reviewerUserId,
  approved,
  feedbackNotes
}) {
  return await prisma.stagingItem.update({
    where: { id: stagingItemId },
    data: {
      status: approved ? 'APPROVED' : 'REJECTED',
      reviewedById: reviewerUserId,
      reviewedAt: new Date(),
      description: feedbackNotes ? `${feedbackNotes}` : undefined
    }
  });
}
```

---

## 4. Query & Conflict Escalation Service

```javascript
// src/services/workflow/queryConflict.service.js
import { prisma } from '../../config/prisma.js';

// Developer raises query on specific section
export async function raiseSectionQuery({
  companyId,
  projectId,
  sectionId,
  developerUserId,
  assignedToId,
  title,
  description,
  priority = 'MEDIUM'
}) {
  return await prisma.query.create({
    data: {
      companyId,
      projectId,
      sectionId,
      raisedById: developerUserId,
      assignedToId,
      title,
      description,
      priority,
      status: 'OPEN'
    }
  });
}

// Escalate requirement conflict directly to Dev Head
export async function flagRequirementConflict({
  companyId,
  projectId,
  sectionId,
  reporterUserId,
  devHeadUserId,
  title,
  description,
  requirementContext,
  severity = 'HIGH'
}) {
  return await prisma.conflict.create({
    data: {
      companyId,
      projectId,
      sectionId,
      raisedById: reporterUserId,
      assignedToId: devHeadUserId,
      title,
      description,
      requirementContext,
      severity,
      status: 'OPEN'
    }
  });
}
```
