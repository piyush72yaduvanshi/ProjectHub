# 🚀 Project Management & Lifecycle Architecture

> Complete technical guide to Project Stages, Member Assignments, Granular Scoping, SLA Tracking, and Stage Transitions in ProjectHub.

---

## 📋 Table of Contents

1. [Architecture & Project Lifecycle](#architecture--project-lifecycle)
2. [Domain Models & Schema](#domain-models--schema)
   - [Project](#1-project-model)
   - [ProjectMember](#2-projectmember-model)
   - [ProjectAssignment](#3-projectassignment-model)
   - [ProjectMemberPermission](#4-projectmemberpermission-model)
   - [ProjectStageHistory](#5-projectstagehistory-model)
   - [ProjectStageSla](#6-projectstagesla-model)
   - [ProjectEvent & ProjectReview](#7-projectevent--projectreview-models)
3. [10-Stage Project Lifecycle State Machine](#10-stage-project-lifecycle-state-machine)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: Initialize Project with Team Assignments & SLAs](#example-1-initialize-project-with-team-assignments--slas)
   - [Example 2: Atomic Stage Progression with SLA Completion](#example-2-atomic-stage-progression-with-sla-completion)
   - [Example 3: Query Filtered Projects with Role-Based Scoping](#example-3-query-filtered-projects-with-role-based-scoping)
   - [Example 4: Assign Specific Member Scopes (Frontend / Backend / QA)](#example-4-assign-specific-member-scopes-frontend--backend--qa)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🏗️ Architecture & Project Lifecycle

In ProjectHub, a `Project` is the central operational unit coordinating documentation, designs, developer tasks, QA test suites, and client access:
- **10 Formal Stages**: `INTAKE` ➡️ `QUOTATION` ➡️ `STUDY` ➡️ `DOCUMENTATION` ➡️ `DESIGN` ➡️ `VERIFICATION` ➡️ `PUBLISHED` ➡️ `EXECUTION` ➡️ `QA` ➡️ `DELIVERED`.
- **Visibility Levels**: `PRIVATE`, `COMPANY`, `PROJECT_MEMBERS`.
- **Role-Based Scoping**: Members can be scoped to `FRONTEND_ONLY`, `BACKEND_ONLY`, `BOTH`, or `FULL_ACCESS`, ensuring developers only see what they need to build.
- **SLA Engine**: Every stage has a target duration (`ProjectStageSla`). If overdue, it marks `breachedAt`.

```mermaid
flowchart LR
    Intake[1. INTAKE] --> Quot[2. QUOTATION]
    Quot --> Study[3. STUDY]
    Study --> Doc[4. DOCUMENTATION]
    Doc --> Des[5. DESIGN]
    Des --> Verif[6. VERIFICATION]
    Verif --> Pub[7. PUBLISHED]
    Pub --> Exec[8. EXECUTION]
    Exec --> QA[9. QA]
    QA --> Del[10. DELIVERED]
```

---

## 🏛️ Domain Models & Schema

### 1. Project Model

**Purpose:** Root container holding all documents, designs, tasks, and audit logs.

```prisma
model Project {
  id              String            @id @default(uuid()) @db.Uuid
  companyId       String            @db.Uuid
  clientId        String?           @db.Uuid
  leadId          String?           @db.Uuid
  name            String
  code            String            // e.g. "PRJ-2026-001"
  description     String?
  stage           ProjectStage      @default(INTAKE)
  status          ProjectStatus     @default(ACTIVE)
  visibility      ProjectVisibility @default(COMPANY)
  priority        Int               @default(1)
  ownerId         String            @db.Uuid
  createdById     String            @db.Uuid
  startDate       DateTime?
  targetEndDate   DateTime?
  completedAt     DateTime?
  cancelledAt     DateTime?
  cancelledReason String?
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt
  deletedAt       DateTime?

  company         Company           @relation(fields: [companyId], references: [id])
  client          Client?           @relation(fields: [clientId], references: [id])
  lead            Lead?             @relation(fields: [leadId], references: [id])
  owner           User              @relation("ProjectOwner", fields: [ownerId], references: [id])
  createdBy       User              @relation("ProjectCreator", fields: [createdById], references: [id])

  members          ProjectMember[]
  assignments      ProjectAssignment[]
  permissions      ProjectMemberPermission[]
  stageHistory     ProjectStageHistory[]
  stageSlas        ProjectStageSla[]
  documents        ProjectDocument[]
  documentSections DocumentSection[]
  designs          Design[]
  tasks            Task[]
  stagingItems     StagingItem[]
  queries          Query[]
  conflicts        Conflict[]
  reviews          ProjectReview[]
  projectEvents    ProjectEvent[]
  testCases        TestCase[]
  testRuns         TestRun[]
  defects          Defect[]
  qaSignoffs       QASignoff[]
  apiCollections   ApiCollection[]
  projectChat      ProjectChat?
  projectPoc       ProjectPoc?
  handbook         Handbook?

  @@unique([companyId, code])
  @@index([companyId])
  @@index([companyId, status])
  @@index([companyId, stage])
  @@map("projects")
}

enum ProjectStage {
  INTAKE
  QUOTATION
  STUDY
  DOCUMENTATION
  DESIGN
  VERIFICATION
  PUBLISHED
  EXECUTION
  QA
  DELIVERED
}

enum ProjectStatus {
  ACTIVE
  ON_HOLD
  COMPLETED
  CANCELLED
  ARCHIVED
}

enum ProjectVisibility {
  PRIVATE
  COMPANY
  PROJECT_MEMBERS
}
```

---

### 2. ProjectMember Model

**Purpose:** Associates a company user as a participating member of a project.

```prisma
model ProjectMember {
  id        String              @id @default(uuid()) @db.Uuid
  companyId String              @db.Uuid
  projectId String              @db.Uuid
  userId    String              @db.Uuid
  access    ProjectMemberAccess @default(VIEW)
  joinedAt  DateTime            @default(now())
  leftAt    DateTime?
  isActive  Boolean             @default(true)
  createdAt DateTime            @default(now())
  updatedAt DateTime            @updatedAt

  company   Company             @relation(fields: [companyId], references: [id], onDelete: Cascade)
  project   Project             @relation(fields: [projectId], references: [id], onDelete: Cascade)
  user      User                @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([projectId, userId])
  @@index([companyId])
  @@index([projectId, isActive])
  @@index([userId])
  @@map("project_members")
}

enum ProjectMemberAccess {
  VIEW
  EDIT
  ADMIN
}
```

---

### 3. ProjectAssignment Model

**Purpose:** Defines functional leadership roles (Dev Head, TL, Backend Dev, QA) and visibility scoping on the project.

```prisma
model ProjectAssignment {
  id           String             @id @default(uuid()) @db.Uuid
  companyId    String             @db.Uuid
  projectId    String             @db.Uuid
  userId       String             @db.Uuid
  assignedById String             @db.Uuid
  type         AssignmentType
  accessLevel  ProjectAccessLevel @default(FULL_ACCESS)
  assignedAt   DateTime           @default(now())
  startDate    DateTime?
  endDate      DateTime?
  isActive     Boolean            @default(true)
  notes        String?
  createdAt    DateTime           @default(now())
  updatedAt    DateTime           @updatedAt

  company      Company            @relation(fields: [companyId], references: [id], onDelete: Cascade)
  project      Project            @relation(fields: [projectId], references: [id], onDelete: Cascade)
  user         User               @relation("ProjectAssignmentsUser", fields: [userId], references: [id])
  assignedBy   User               @relation("ProjectAssignmentActor", fields: [assignedById], references: [id])

  @@index([companyId])
  @@index([projectId, isActive])
  @@index([userId, isActive])
  @@index([type])
  @@map("project_assignments")
}

enum AssignmentType {
  PROJECT_OWNER
  PROJECT_MANAGER
  TEAM_LEAD
  DEVELOPER
  QA
  DESIGNER
  REVIEWER
  BACKEND_HEAD
  FRONTEND_HEAD
  QA_HEAD
  DESIGN_HEAD
}

enum ProjectAccessLevel {
  FRONTEND_ONLY
  BACKEND_ONLY
  BOTH
  OVERVIEW_ONLY
  FULL_ACCESS
}
```

---

### 4. ProjectMemberPermission Model

**Purpose:** Project-level overrides granting or denying specific actions to an individual member.

```prisma
model ProjectMemberPermission {
  id           String           @id @default(uuid()) @db.Uuid
  companyId    String           @db.Uuid
  projectId    String           @db.Uuid
  userId       String           @db.Uuid
  permissionId String           @db.Uuid
  effect       PermissionEffect @default(ALLOW)
  createdAt    DateTime         @default(now())
  updatedAt    DateTime         @updatedAt

  company      Company          @relation(fields: [companyId], references: [id], onDelete: Cascade)
  project      Project          @relation(fields: [projectId], references: [id], onDelete: Cascade)
  user         User             @relation(fields: [userId], references: [id], onDelete: Cascade)
  permission   Permission       @relation(fields: [permissionId], references: [id], onDelete: Cascade)

  @@unique([projectId, userId, permissionId])
  @@index([companyId])
  @@map("project_member_permissions")
}
```

---

### 5. ProjectStageHistory Model

**Purpose:** Immutable audit trail tracking every stage change, transition reason, and actor.

```prisma
model ProjectStageHistory {
  id          String        @id @default(uuid()) @db.Uuid
  companyId   String        @db.Uuid
  projectId   String        @db.Uuid
  fromStage   ProjectStage?
  toStage     ProjectStage
  changedById String        @db.Uuid
  reason      String?
  metadata    Json?
  changedAt   DateTime      @default(now())

  company     Company       @relation(fields: [companyId], references: [id], onDelete: Cascade)
  project     Project       @relation(fields: [projectId], references: [id], onDelete: Cascade)
  changedBy   User          @relation("ProjectStageChangeActor", fields: [changedById], references: [id])

  @@index([companyId])
  @@index([projectId, changedAt])
  @@map("project_stage_history")
}
```

---

### 6. ProjectStageSla Model

**Purpose:** Configures and measures SLA deadlines for each individual phase of the project.

```prisma
model ProjectStageSla {
  id          String       @id @default(uuid()) @db.Uuid
  companyId   String       @db.Uuid
  projectId   String       @db.Uuid
  stage       ProjectStage
  targetHours Int          // e.g. 72 hours for TECHNICAL_STUDY
  startedAt   DateTime?
  dueAt       DateTime?
  completedAt DateTime?
  breachedAt  DateTime?
  createdAt   DateTime     @default(now())
  updatedAt   DateTime     @updatedAt

  company     Company      @relation(fields: [companyId], references: [id], onDelete: Cascade)
  project     Project      @relation(fields: [projectId], references: [id], onDelete: Cascade)

  @@unique([projectId, stage])
  @@index([companyId])
  @@index([projectId, dueAt])
  @@map("project_stage_slas")
}
```

---

### 7. ProjectEvent & ProjectReview Models

**Purpose:** Chronological project feed activity and formal sign-offs.

```prisma
model ProjectEvent {
  id          String   @id @default(uuid()) @db.Uuid
  companyId   String   @db.Uuid
  projectId   String   @db.Uuid
  actorId     String?  @db.Uuid
  eventType   String
  title       String
  description String?
  entityType  String?
  entityId    String?
  metadata    Json?
  createdAt   DateTime @default(now())

  company     Company  @relation(fields: [companyId], references: [id])
  project     Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  actor       User?    @relation("ProjectEventActor", fields: [actorId], references: [id], onDelete: SetNull)

  @@index([companyId])
  @@index([projectId, createdAt])
  @@map("project_events")
}

model ProjectReview {
  id                String              @id @default(uuid()) @db.Uuid
  companyId         String              @db.Uuid
  projectId         String              @db.Uuid
  documentVersionId String?             @db.Uuid
  reviewerId        String              @db.Uuid
  type              ProjectReviewType
  status            ProjectReviewStatus @default(PENDING)
  reason            String?
  reviewedAt        DateTime?
  createdAt         DateTime            @default(now())
  updatedAt         DateTime            @updatedAt

  company           Company             @relation(fields: [companyId], references: [id])
  project           Project             @relation(fields: [projectId], references: [id], onDelete: Cascade)
  documentVersion   DocumentVersion?    @relation(fields: [documentVersionId], references: [id])
  reviewer          User                @relation("ProjectReviewer", fields: [reviewerId], references: [id])

  @@index([companyId])
  @@index([projectId])
  @@map("project_reviews")
}
```

---

## 💻 Backend Implementation Examples

### Example 1: Initialize Project with Team Assignments & SLAs

```javascript
// src/services/project/projectInit.service.js
import { prisma } from '../../config/prisma.js';

export async function initializeProjectWithTeam({
  companyId,
  name,
  code,
  clientId,
  ownerId,
  createdById,
  teamLeadId,
  devHeadId,
  qaHeadId,
  targetEndDate
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Create Project
    const now = new Date();
    const project = await tx.project.create({
      data: {
        companyId,
        clientId,
        name,
        code,
        stage: 'STUDY', // Technical Study
        status: 'ACTIVE',
        visibility: 'COMPANY',
        priority: 1,
        ownerId,
        createdById,
        startDate: now,
        targetEndDate,
        // Auto-create Project Chat room
        projectChat: {
          create: { companyId }
        }
      }
    });

    // 2. Add Key Members & Assignments
    const assignments = [
      { userId: devHeadId, type: 'DEV_HEAD', access: 'ADMIN', accessLevel: 'FULL_ACCESS' },
      { userId: teamLeadId, type: 'TEAM_LEAD', access: 'EDIT', accessLevel: 'BOTH' },
      { userId: qaHeadId, type: 'QA_HEAD', access: 'EDIT', accessLevel: 'FULL_ACCESS' }
    ];

    for (const a of assignments) {
      if (!a.userId) continue;

      await tx.projectMember.create({
        data: {
          companyId,
          projectId: project.id,
          userId: a.userId,
          access: a.access
        }
      });

      await tx.projectAssignment.create({
        data: {
          companyId,
          projectId: project.id,
          userId: a.userId,
          assignedById: createdById,
          type: a.type,
          accessLevel: a.accessLevel
        }
      });
    }

    // 3. Configure Stage SLAs
    const slaConfig = [
      { stage: 'STUDY', hours: 48 },
      { stage: 'DOCUMENTATION', hours: 72 },
      { stage: 'DESIGN', hours: 96 },
      { stage: 'VERIFICATION', hours: 24 },
      { stage: 'EXECUTION', hours: 240 },
      { stage: 'QA', hours: 72 }
    ];

    for (const s of slaConfig) {
      const isCurrent = s.stage === 'STUDY';
      await tx.projectStageSla.create({
        data: {
          companyId,
          projectId: project.id,
          stage: s.stage,
          targetHours: s.hours,
          startedAt: isCurrent ? now : null,
          dueAt: isCurrent ? new Date(now.getTime() + s.hours * 3600000) : null
        }
      });
    }

    // 4. Initial Audit Log
    await tx.projectStageHistory.create({
      data: {
        companyId,
        projectId: project.id,
        toStage: 'STUDY',
        changedById: createdById,
        reason: 'Project initialized for technical study'
      }
    });

    return project;
  });
}
```

---

### Example 2: Atomic Stage Progression with SLA Completion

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
    const project = await tx.project.findUniqueOrThrow({
      where: { id: projectId }
    });

    const fromStage = project.stage;
    const now = new Date();

    // 1. Mark current stage SLA completed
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

    // 2. Start next stage SLA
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

    // 4. Record Stage History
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

    // 5. Emit Project Feed Event
    await tx.projectEvent.create({
      data: {
        companyId,
        projectId,
        actorId: actorUserId,
        eventType: 'PROJECT_STAGE_CHANGED',
        title: `Project stage moved to ${toStage}`,
        description: reason || `Transitioned from ${fromStage} to ${toStage}`
      }
    });

    return updatedProject;
  });
}
```

---

### Example 3: Query Filtered Projects with Role-Based Scoping

```javascript
// src/services/project/projectQuery.service.js
import { prisma } from '../../config/prisma.js';

export async function getUserAccessibleProjects({ companyId, userId, userRole }) {
  // If Owner or Manager, see all company projects
  if (['owner', 'manager'].includes(userRole)) {
    return await prisma.project.findMany({
      where: { companyId, deletedAt: null },
      include: {
        owner: { select: { id: true, name: true } },
        stageSlas: { where: { completedAt: null } }
      }
    });
  }

  // Individual contributors see projects they are assigned to
  return await prisma.project.findMany({
    where: {
      companyId,
      deletedAt: null,
      members: {
        some: { userId, isActive: true }
      }
    },
    include: {
      assignments: {
        where: { userId, isActive: true }
      },
      stageSlas: { where: { completedAt: null } }
    }
  });
}
```

---

### Example 4: Assign Specific Member Scopes (Frontend / Backend / QA)

```javascript
// src/services/project/assignment.service.js
import { prisma } from '../../config/prisma.js';

export async function assignProjectDeveloper({
  companyId,
  projectId,
  developerUserId,
  actorUserId,
  roleType,     // "DEVELOPER"
  accessLevel   // "FRONTEND_ONLY" or "BACKEND_ONLY"
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Ensure member exists
    await tx.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: developerUserId } },
      update: { isActive: true },
      create: {
        companyId,
        projectId,
        userId: developerUserId,
        access: 'EDIT'
      }
    });

    // 2. Set granular assignment scope
    const assignment = await tx.projectAssignment.create({
      data: {
        companyId,
        projectId,
        userId: developerUserId,
        assignedById: actorUserId,
        type: roleType,
        accessLevel
      }
    });

    return assignment;
  });
}
```

---

## 📡 Frontend Integration Contract

### GET `/api/v1/projects/:id`
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "c1c2c3c4-1111-2222-3333-444444444444",
    "name": "Cloud CRM Portal",
    "code": "PRJ-2026-001",
    "stage": "DOCUMENTATION",
    "status": "ACTIVE",
    "currentSla": {
      "stage": "DOCUMENTATION",
      "targetHours": 72,
      "dueAt": "2026-09-19T18:00:00.000Z",
      "isBreached": false
    },
    "myAssignment": {
      "type": "DEVELOPER",
      "accessLevel": "BACKEND_ONLY"
    },
    "membersCount": 6
  }
}
```
