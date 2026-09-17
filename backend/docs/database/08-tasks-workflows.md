# 🛠️ Tasks, Workflows & Execution Architecture

> Technical guide to Step 10 (Executions), Task Hierarchies, Junior Developer Staging Reviews, Developer Queries, and Architectural Conflicts in ProjectHub.

---

## 📋 Table of Contents

1. [Workflow & Infographic Mapping](#workflow--infographic-mapping)
2. [Domain Models & Schema](#domain-models--schema)
   - [Task & Subtask Hierarchy](#1-task--subtask-hierarchy-model)
   - [TaskComment, TaskHistory & TaskAttachment](#2-taskcomment-taskhistory--taskattachment-models)
   - [StagingItem (Junior Dev Code Handoff)](#3-stagingitem-junior-dev-code-handoff-model)
   - [Query & QueryComment](#4-query--querycomment-models)
   - [Conflict & ConflictComment](#5-conflict--conflictcomment-models)
3. [Lifecycle State Machines](#lifecycle-state-machines)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: Create Task with Subtasks Linked to Document Section](#example-1-create-task-with-subtasks-linked-to-document-section)
   - [Example 2: Atomic Task Status Transition with Audit History](#example-2-atomic-task-status-transition-with-audit-history)
   - [Example 3: Junior Developer Staging Item Submission & Senior Review](#example-3-junior-developer-staging-item-submission--senior-review)
   - [Example 4: Developer Raises Query on Specification ➡️ TL Resolves](#example-4-developer-raises-query-on-specification-️-tl-resolves)
   - [Example 5: Architectural Conflict Resolution Workflow](#example-5-architectural-conflict-resolution-workflow)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🎯 Workflow & Infographic Mapping

In ProjectHub's 12-Step Lifecycle, **Step 10: Executions** is where developers translate verified specifications into code:
- **Task Hierarchy**: Tasks are partitioned from `DocumentSection` items and can contain parent-child subtasks (`parentTaskId`).
- **Junior Developer Governance (`StagingItem`)**: Junior engineers do not commit straight to core deliverables; they submit working items into `StagingItem` for Senior Developer/TL verification.
- **Developer Clarification Loop (`Query`)**: When requirements are unclear, engineers raise structured `Query` records directly linked to the ambiguous `DocumentSection`.
- **Architectural Discrepancies (`Conflict`)**: Inconsistencies between Frontend and Backend specifications or database schemas are flagged as `Conflict` with severity levels until formally resolved by the Dev Head.

```mermaid
flowchart TD
    Section[Approved DocumentSection] -->|Decomposed into| Task[Task / Subtasks]
    Task -->|Assigned to Senior Dev| Senior[Direct Execution]
    Task -->|Assigned to Junior Dev| Junior[Junior Execution]
    Junior -->|Submits Work| Stage[StagingItem]
    Stage -->|TL / Senior Reviews| StageAppr[Approved & Merged]

    Dev[Developer] -->|Ambiguous Spec| Q[Raise Query on Section]
    Q -->|TL Answers & Resolves| QRes[Query Resolved]

    Dev -->|Spec Mismatch (FE vs BE)| C[Raise Conflict]
    C -->|Dev Head Resolves| CRes[Conflict Resolved & Spec Updated]
```

---

## 🏛️ Domain Models & Schema

### 1. Task & Subtask Hierarchy Model

**Purpose:** Actionable developer assignments supporting recursive sub-tasks and document section lineage.

```prisma
model Task {
  id               String       @id @default(uuid()) @db.Uuid
  companyId        String       @db.Uuid
  projectId        String       @db.Uuid
  sectionId        String?      @db.Uuid
  parentTaskId     String?      @db.Uuid
  title            String
  description      String?
  status           TaskStatus   @default(TODO)
  priority         TaskPriority @default(MEDIUM)
  assignedToId     String?      @db.Uuid
  createdById      String       @db.Uuid
  estimatedMinutes Int?
  actualMinutes    Int?
  dueDate          DateTime?
  completedAt      DateTime?
  createdAt        DateTime     @default(now())
  updatedAt        DateTime     @updatedAt
  deletedAt        DateTime?

  company          Company      @relation(fields: [companyId], references: [id])
  project          Project      @relation(fields: [projectId], references: [id], onDelete: Cascade)
  section          DocumentSection? @relation(fields: [sectionId], references: [id])
  parentTask       Task?        @relation("TaskHierarchy", fields: [parentTaskId], references: [id])
  subtasks         Task[]       @relation("TaskHierarchy")
  assignedTo       User?        @relation("TaskAssignee", fields: [assignedToId], references: [id])
  createdBy        User         @relation("TaskCreator", fields: [createdById], references: [id])

  comments         TaskComment[]
  history          TaskHistory[]
  attachments      TaskAttachment[]

  @@index([companyId])
  @@index([projectId])
  @@index([sectionId])
  @@index([parentTaskId])
  @@index([assignedToId])
  @@index([status])
  @@index([priority])
  @@map("tasks")
}

enum TaskStatus {
  TODO
  IN_PROGRESS
  BLOCKED
  IN_REVIEW
  COMPLETED
  CANCELLED
}

enum TaskPriority {
  LOW
  MEDIUM
  HIGH
  CRITICAL
}
```

---

### 2. TaskComment, TaskHistory & TaskAttachment Models

**Purpose:** Collaboration notes, immutable audit logs of field changes, and linked file assets.

```prisma
model TaskComment {
  id        String   @id @default(uuid()) @db.Uuid
  companyId String   @db.Uuid
  taskId    String   @db.Uuid
  authorId  String   @db.Uuid
  message   String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  company   Company  @relation(fields: [companyId], references: [id])
  task      Task     @relation(fields: [taskId], references: [id], onDelete: Cascade)
  author    User     @relation("TaskCommentAuthor", fields: [authorId], references: [id])

  @@index([taskId, createdAt])
  @@map("task_comments")
}

model TaskHistory {
  id        String   @id @default(uuid()) @db.Uuid
  companyId String   @db.Uuid
  taskId    String   @db.Uuid
  actorId   String   @db.Uuid
  field     String   // "status", "assignedToId", "dueDate"
  oldValue  String?
  newValue  String?
  createdAt DateTime @default(now())

  company   Company  @relation(fields: [companyId], references: [id])
  task      Task     @relation(fields: [taskId], references: [id], onDelete: Cascade)
  actor     User     @relation("TaskHistoryActor", fields: [actorId], references: [id])

  @@index([taskId, createdAt])
  @@map("task_history")
}

model TaskAttachment {
  id        String    @id @default(uuid()) @db.Uuid
  companyId String    @db.Uuid
  taskId    String    @db.Uuid
  fileId    String    @db.Uuid
  createdAt DateTime  @default(now())

  company   Company   @relation(fields: [companyId], references: [id], onDelete: Cascade)
  task      Task      @relation(fields: [taskId], references: [id], onDelete: Cascade)
  file      FileAsset @relation(fields: [fileId], references: [id], onDelete: Cascade)

  @@unique([taskId, fileId])
  @@map("task_attachments")
}
```

---

### 3. StagingItem (Junior Dev Code Handoff) Model

**Purpose:** Isolated sandbox deliverable where Junior Developers stage deliverables for Senior Review.

```prisma
model StagingItem {
  id           String        @id @default(uuid()) @db.Uuid
  companyId    String        @db.Uuid
  projectId    String        @db.Uuid
  userId       String        @db.Uuid // Junior Developer
  fileId       String?       @db.Uuid
  title        String
  description  String?
  status       StagingStatus @default(DRAFT)
  submittedAt  DateTime?
  reviewedAt   DateTime?
  reviewedById String?       @db.Uuid
  createdAt    DateTime      @default(now())
  updatedAt    DateTime      @updatedAt

  company      Company       @relation(fields: [companyId], references: [id])
  project      Project       @relation(fields: [projectId], references: [id], onDelete: Cascade)
  user         User          @relation("StagingOwner", fields: [userId], references: [id])
  file         FileAsset?    @relation(fields: [fileId], references: [id])
  reviewedBy   User?         @relation("StagingReviewer", fields: [reviewedById], references: [id])

  @@index([projectId])
  @@index([userId])
  @@index([status])
  @@map("staging_items")
}

enum StagingStatus {
  DRAFT
  SUBMITTED
  IN_REVIEW
  APPROVED
  REJECTED
}
```

---

### 4. Query & QueryComment Models

**Purpose:** Developer clarification ticket linked to a specific document section.

```prisma
model Query {
  id           String        @id @default(uuid()) @db.Uuid
  companyId    String        @db.Uuid
  projectId    String        @db.Uuid
  sectionId    String?       @db.Uuid
  raisedById   String        @db.Uuid
  assignedToId String?       @db.Uuid
  title        String
  description  String
  priority     QueryPriority @default(MEDIUM)
  status       QueryStatus   @default(OPEN)
  dueDate      DateTime?
  resolvedAt   DateTime?
  resolution   String?
  createdAt    DateTime      @default(now())
  updatedAt    DateTime      @updatedAt

  company      Company       @relation(fields: [companyId], references: [id])
  project      Project       @relation(fields: [projectId], references: [id], onDelete: Cascade)
  section      DocumentSection? @relation(fields: [sectionId], references: [id])
  raisedBy     User          @relation("QueryRaisedBy", fields: [raisedById], references: [id])
  assignedTo   User?         @relation("QueryAssignee", fields: [assignedToId], references: [id])
  comments     QueryComment[]

  @@index([projectId])
  @@index([sectionId])
  @@index([status])
  @@index([priority])
  @@map("queries")
}

model QueryComment {
  id        String   @id @default(uuid()) @db.Uuid
  companyId String   @db.Uuid
  queryId   String   @db.Uuid
  authorId  String   @db.Uuid
  message   String
  createdAt DateTime @default(now())

  company   Company  @relation(fields: [companyId], references: [id], onDelete: Cascade)
  query     Query    @relation(fields: [queryId], references: [id], onDelete: Cascade)
  author    User     @relation("QueryCommentAuthor", fields: [authorId], references: [id])

  @@index([queryId, createdAt])
  @@map("query_comments")
}

enum QueryStatus {
  OPEN
  ASSIGNED
  IN_PROGRESS
  ANSWERED
  RESOLVED
  CLOSED
  REOPENED
}

enum QueryPriority {
  LOW
  MEDIUM
  HIGH
  CRITICAL
}
```

---

### 5. Conflict & ConflictComment Models

**Purpose:** Technical and architectural discrepancies between functional areas (Frontend vs Backend).

```prisma
model Conflict {
  id                 String           @id @default(uuid()) @db.Uuid
  companyId          String           @db.Uuid
  projectId          String           @db.Uuid
  sectionId          String?          @db.Uuid
  raisedById         String           @db.Uuid
  assignedToId       String?          @db.Uuid
  title              String
  description        String
  requirementContext String?
  severity           ConflictSeverity @default(MEDIUM)
  status             ConflictStatus   @default(OPEN)
  resolutionNote     String?
  resolvedById       String?          @db.Uuid
  resolvedAt         DateTime?
  createdAt          DateTime         @default(now())
  updatedAt          DateTime         @updatedAt

  company            Company          @relation(fields: [companyId], references: [id])
  project            Project          @relation(fields: [projectId], references: [id], onDelete: Cascade)
  section            DocumentSection? @relation(fields: [sectionId], references: [id])
  raisedBy           User             @relation("ConflictRaisedBy", fields: [raisedById], references: [id])
  assignedTo         User?            @relation("ConflictAssignee", fields: [assignedToId], references: [id])
  resolvedBy         User?            @relation("ConflictResolver", fields: [resolvedById], references: [id])
  comments           ConflictComment[]

  @@index([projectId])
  @@index([status])
  @@index([severity])
  @@map("conflicts")
}

model ConflictComment {
  id         String   @id @default(uuid()) @db.Uuid
  companyId  String   @db.Uuid
  conflictId String   @db.Uuid
  authorId   String   @db.Uuid
  message    String
  createdAt  DateTime @default(now())

  company    Company  @relation(fields: [companyId], references: [id], onDelete: Cascade)
  conflict   Conflict @relation(fields: [conflictId], references: [id], onDelete: Cascade)
  author     User     @relation("ConflictCommentAuthor", fields: [authorId], references: [id])

  @@index([conflictId, createdAt])
  @@map("conflict_comments")
}

enum ConflictStatus {
  OPEN
  INVESTIGATING
  RESOLVED
  REJECTED
  CLOSED
}

enum ConflictSeverity {
  LOW
  MEDIUM
  HIGH
  CRITICAL
}
```

---

## 💻 Backend Implementation Examples

### Example 1: Create Task with Subtasks Linked to Document Section

```javascript
// src/services/task/task.service.js
import { prisma } from '../../config/prisma.js';

export async function createFeatureTaskWithSubtasks({
  companyId,
  projectId,
  sectionId,
  creatorUserId,
  assigneeUserId,
  title,
  description,
  estimatedMinutes,
  dueDate,
  subtasks = []
}) {
  return await prisma.task.create({
    data: {
      companyId,
      projectId,
      sectionId,
      createdById: creatorUserId,
      assignedToId: assigneeUserId,
      title,
      description,
      status: 'TODO',
      priority: 'HIGH',
      estimatedMinutes,
      dueDate,
      subtasks: {
        create: subtasks.map(sub => ({
          companyId,
          projectId,
          sectionId,
          createdById: creatorUserId,
          assignedToId: sub.assignedToId || assigneeUserId,
          title: sub.title,
          status: 'TODO',
          priority: sub.priority || 'MEDIUM',
          estimatedMinutes: sub.estimatedMinutes
        }))
      }
    },
    include: { subtasks: true }
  });
}
```

---

### Example 2: Atomic Task Status Transition with Audit History

```javascript
// src/services/task/taskTransition.service.js
import { prisma } from '../../config/prisma.js';

export async function updateTaskStatus({ companyId, taskId, actorUserId, newStatus }) {
  return await prisma.$transaction(async (tx) => {
    const task = await tx.task.findUniqueOrThrow({
      where: { id: taskId }
    });

    const oldStatus = task.status;
    if (oldStatus === newStatus) return task;

    // 1. Update status
    const updatedTask = await tx.task.update({
      where: { id: taskId },
      data: {
        status: newStatus,
        completedAt: newStatus === 'COMPLETED' ? new Date() : null
      }
    });

    // 2. Record Task History
    await tx.taskHistory.create({
      data: {
        companyId,
        taskId,
        actorId: actorUserId,
        field: 'status',
        oldValue: oldStatus,
        newValue: newStatus
      }
    });

    return updatedTask;
  });
}
```

---

### Example 3: Junior Developer Staging Item Submission & Senior Review

```javascript
// src/services/workflow/staging.service.js
import { prisma } from '../../config/prisma.js';

// Junior dev submits code asset
export async function submitStagingItem({ companyId, projectId, juniorUserId, fileId, title, description }) {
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

// Team Lead reviews and approves staging item
export async function reviewStagingItem({ stagingItemId, reviewerUserId, approved }) {
  return await prisma.stagingItem.update({
    where: { id: stagingItemId },
    data: {
      status: approved ? 'APPROVED' : 'REJECTED',
      reviewedById: reviewerUserId,
      reviewedAt: new Date()
    }
  });
}
```

---

### Example 4: Developer Raises Query on Specification ➡️ TL Resolves

```javascript
// src/services/workflow/query.service.js
import { prisma } from '../../config/prisma.js';

export async function raiseSpecificationQuery({
  companyId,
  projectId,
  sectionId,
  developerUserId,
  assignedToId,
  title,
  description,
  priority = 'HIGH'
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

export async function resolveQuery({ queryId, resolverUserId, resolutionText }) {
  return await prisma.$transaction(async (tx) => {
    const query = await tx.query.update({
      where: { id: queryId },
      data: {
        status: 'RESOLVED',
        resolution: resolutionText,
        resolvedAt: new Date()
      }
    });

    await tx.queryComment.create({
      data: {
        companyId: query.companyId,
        queryId,
        authorId: resolverUserId,
        message: `Resolution: ${resolutionText}`
      }
    });

    return query;
  });
}
```

---

### Example 5: Architectural Conflict Resolution Workflow

```javascript
// src/services/workflow/conflict.service.js
import { prisma } from '../../config/prisma.js';

export async function resolveConflictByDevHead({ conflictId, devHeadUserId, resolutionNote }) {
  return await prisma.conflict.update({
    where: { id: conflictId },
    data: {
      status: 'RESOLVED',
      resolvedById: devHeadUserId,
      resolvedAt: new Date(),
      resolutionNote
    }
  });
}
```

---

## 📡 Frontend Integration Contract

### GET `/api/v1/projects/:projectId/queries`
**Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "q-101",
      "title": "JWT Expiry vs Redis Blacklist Strategy",
      "priority": "HIGH",
      "status": "RESOLVED",
      "raisedBy": {
        "id": "u-dev-1",
        "name": "Backend Developer"
      },
      "assignedTo": {
        "id": "u-tl-1",
        "name": "Team Lead"
      },
      "sectionKey": "BACKEND",
      "resolution": "Use 15m short-lived access tokens with Redis session revocation"
    }
  ]
}
```
