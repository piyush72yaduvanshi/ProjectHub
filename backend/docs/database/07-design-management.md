# 🎨 Design Management & UI/UX Workflow Architecture

> Technical guide to Step 6 (Design Handoff) and Step 7 (Design Completion), Screen Assignments, Asset Storage, Versioning, and Feedback in ProjectHub.

---

## 📋 Table of Contents

1. [Workflow & Infographic Mapping](#workflow--infographic-mapping)
2. [Domain Models & Schema](#domain-models--schema)
   - [Design](#1-design-model)
   - [DesignAssignment](#2-designassignment-model)
   - [DesignAsset](#3-designasset-model)
   - [DesignVersion](#4-designversion-model)
   - [DesignFeedback](#5-designfeedback-model)
3. [Design Lifecycle State Machine](#design-lifecycle-state-machine)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: Step 6 - Design Head Handoff & Screen Assignment](#example-1-step-6---design-head-handoff--screen-assignment)
   - [Example 2: Designer Asset Upload & Version Creation](#example-2-designer-asset-upload--version-creation)
   - [Example 3: Interactive Review & Design Feedback Cycle](#example-3-interactive-review--design-feedback-cycle)
   - [Example 4: Step 7 - Design Head Approval & Project Stage Progression](#example-4-step-7---design-head-approval--project-stage-progression)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🎯 Workflow & Infographic Mapping

In ProjectHub's 12-Step Lifecycle, **Design Management** transforms technical document specifications into tangible UI/UX screens:
- **Step 6: Design Handoff**: Once the Frontend/UI_UX sections are documented, the Design Head breaks down screens and assigns individual screen deliverables (`DesignAssignment`) to UI/UX Designers with due dates.
- **Step 7: Design Completion**: Designers upload screen mockups (`DesignAsset`), link interactive prototypes (Figma/Adobe XD via `DesignVersion`), and resolve review comments (`DesignFeedback`). Once all screens are approved, the project transitions towards Execution.

```mermaid
flowchart TD
    Doc[Document: UI_UX Section Approved] -->|Step 6 Handoff| DH[Design Head]
    DH -->|Assigns Screen| DA[DesignAssignment]
    DA -->|Assigned to| Des[UI/UX Designer]
    Des -->|Uploads Mockups| Asset[DesignAsset & MinIO S3]
    Des -->|Creates Revision| DV[DesignVersion]
    DH -->|Reviews & Leaves Notes| DF[DesignFeedback]
    DF -->|Resolved| Appr[Step 7: Design Head Approval]
    Appr -->|Design Status: APPROVED| Exec[Handoff to Frontend Execution]
```

---

## 🏛️ Domain Models & Schema

### 1. Design Model

**Purpose:** Top-level design container linked to a project and an optional document section.

```prisma
model Design {
  id          String       @id @default(uuid()) @db.Uuid
  companyId   String       @db.Uuid
  projectId   String       @db.Uuid
  sectionId   String?      @db.Uuid // Linked UI_UX DocumentSection
  name        String
  description String?
  status      DesignStatus @default(DRAFT)
  createdById String       @db.Uuid
  createdAt   DateTime     @default(now())
  updatedAt   DateTime     @updatedAt

  company     Company      @relation(fields: [companyId], references: [id], onDelete: Cascade)
  project     Project      @relation(fields: [projectId], references: [id], onDelete: Cascade)
  section     DocumentSection? @relation(fields: [sectionId], references: [id], onDelete: SetNull)
  createdBy   User         @relation("DesignCreator", fields: [createdById], references: [id])

  versions    DesignVersion[]
  feedback    DesignFeedback[]

  @@index([companyId])
  @@index([projectId])
  @@index([sectionId])
  @@map("designs")
}

enum DesignStatus {
  DRAFT
  IN_REVIEW
  APPROVED
  REJECTED
  ARCHIVED
}
```

---

### 2. DesignAssignment Model

**Purpose:** Individual screen task allocated to a designer by the Design Head.

```prisma
model DesignAssignment {
  id           String                 @id @default(uuid()) @db.Uuid
  companyId    String                 @db.Uuid
  projectId    String                 @db.Uuid
  sectionId    String?                @db.Uuid
  designerId   String                 @db.Uuid
  assignedById String                 @db.Uuid // Design Head
  screenName   String                 // e.g. "Customer Checkout Screen"
  screenKey    String?                // e.g. "SCR-CHK-01"
  description  String?
  status       DesignAssignmentStatus @default(ASSIGNED)
  dueDate      DateTime?
  assignedAt   DateTime               @default(now())
  completedAt  DateTime?
  createdAt    DateTime               @default(now())
  updatedAt    DateTime               @updatedAt

  company      Company                @relation(fields: [companyId], references: [id])
  project      Project                @relation(fields: [projectId], references: [id], onDelete: Cascade)
  section      DocumentSection?       @relation(fields: [sectionId], references: [id])
  designer     User                   @relation("DesignerAssignments", fields: [designerId], references: [id])
  assignedBy   User                   @relation("DesignAssignmentCreator", fields: [assignedById], references: [id])

  assets       DesignAsset[]
  versions     DesignVersion[]
  feedback     DesignFeedback[]

  @@index([companyId])
  @@index([projectId])
  @@index([designerId])
  @@index([status])
  @@map("design_assignments")
}

enum DesignAssignmentStatus {
  ASSIGNED
  IN_PROGRESS
  SUBMITTED
  IN_REVIEW
  APPROVED
  REJECTED
  COMPLETED
}
```

---

### 3. DesignAsset Model

**Purpose:** Image mockups, SVG icons, and wireframe files uploaded to MinIO cloud storage.

```prisma
model DesignAsset {
  id           String           @id @default(uuid()) @db.Uuid
  companyId    String           @db.Uuid
  projectId    String           @db.Uuid
  assignmentId String           @db.Uuid
  uploadedById String           @db.Uuid
  name         String
  fileName     String
  mimeType     String           // "image/png", "image/webp", "image/svg+xml"
  fileSize     BigInt
  storageKey   String           // S3 / MinIO object key
  storageUrl   String?
  width        Int?
  height       Int?
  version      Int              @default(1)
  createdAt    DateTime         @default(now())

  company      Company          @relation(fields: [companyId], references: [id])
  project      Project          @relation(fields: [projectId], references: [id], onDelete: Cascade)
  assignment   DesignAssignment @relation(fields: [assignmentId], references: [id], onDelete: Cascade)
  uploadedBy   User             @relation("DesignAssetUploader", fields: [uploadedById], references: [id])

  @@index([companyId])
  @@index([projectId])
  @@index([assignmentId])
  @@map("design_assets")
}
```

---

### 4. DesignVersion Model

**Purpose:** Iterative revision of a screen design with external prototype links (Figma URL) and notes.

```prisma
model DesignVersion {
  id            String            @id @default(uuid()) @db.Uuid
  companyId     String            @db.Uuid
  designId      String            @db.Uuid
  assignmentId  String?           @db.Uuid
  versionNumber Int
  fileId        String?           @db.Uuid // Linked master file
  prototypeUrl  String?           // Figma / InVision share link
  notes         String?
  status        DesignStatus      @default(DRAFT)
  createdById   String            @db.Uuid
  createdAt     DateTime          @default(now())

  company       Company           @relation(fields: [companyId], references: [id], onDelete: Cascade)
  design        Design            @relation(fields: [designId], references: [id], onDelete: Cascade)
  assignment    DesignAssignment? @relation(fields: [assignmentId], references: [id], onDelete: SetNull)
  file          FileAsset?        @relation(fields: [fileId], references: [id], onDelete: SetNull)
  createdBy     User              @relation("DesignVersionCreator", fields: [createdById], references: [id])

  @@unique([designId, versionNumber])
  @@index([companyId])
  @@index([designId])
  @@map("design_versions")
}
```

---

### 5. DesignFeedback Model

**Purpose:** Review comments, visual bug annotations, and feedback resolution tracking.

```prisma
model DesignFeedback {
  id           String            @id @default(uuid()) @db.Uuid
  companyId    String            @db.Uuid
  designId     String            @db.Uuid
  assignmentId String?           @db.Uuid
  versionId    String?           @db.Uuid
  authorId     String            @db.Uuid
  message      String
  status       FeedbackStatus    @default(OPEN)
  createdAt    DateTime          @default(now())
  resolvedAt   DateTime?

  company      Company           @relation(fields: [companyId], references: [id], onDelete: Cascade)
  design       Design            @relation(fields: [designId], references: [id], onDelete: Cascade)
  assignment   DesignAssignment? @relation(fields: [assignmentId], references: [id], onDelete: SetNull)
  author       User              @relation("DesignFeedbackAuthor", fields: [authorId], references: [id])

  @@index([companyId])
  @@index([designId])
  @@index([authorId])
  @@map("design_feedback")
}

enum FeedbackStatus {
  OPEN
  RESOLVED
  REJECTED
}
```

---

## 💻 Backend Implementation Examples

### Example 1: Step 6 - Design Head Handoff & Screen Assignment

```javascript
// src/services/design/assignment.service.js
import { prisma } from '../../config/prisma.js';

export async function createScreenDesignAssignment({
  companyId,
  projectId,
  sectionId,
  designHeadUserId,
  designerUserId,
  screenName,
  screenKey,
  description,
  dueDays = 3
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Ensure master Design entity exists for project
    let design = await tx.design.findFirst({
      where: { projectId, sectionId }
    });

    if (!design) {
      design = await tx.design.create({
        data: {
          companyId,
          projectId,
          sectionId,
          name: `${screenName} Design Suite`,
          createdById: designHeadUserId,
          status: 'DRAFT'
        }
      });
    }

    // 2. Create Design Assignment
    const assignment = await tx.designAssignment.create({
      data: {
        companyId,
        projectId,
        sectionId,
        designerId: designerUserId,
        assignedById: designHeadUserId,
        screenName,
        screenKey,
        description,
        status: 'ASSIGNED',
        dueDate: new Date(Date.now() + dueDays * 86400000)
      }
    });

    // 3. Emit Project Event
    await tx.projectEvent.create({
      data: {
        companyId,
        projectId,
        actorId: designHeadUserId,
        eventType: 'DESIGN_SCREEN_ASSIGNED',
        title: `Design assigned: ${screenName}`,
        description: `Assigned to designer with deadline in ${dueDays} days.`
      }
    });

    return { design, assignment };
  });
}
```

---

### Example 2: Designer Asset Upload & Version Creation

```javascript
// src/services/design/uploadVersion.service.js
import { prisma } from '../../config/prisma.js';

export async function uploadScreenVersion({
  companyId,
  projectId,
  designId,
  assignmentId,
  designerUserId,
  prototypeUrl,
  notes,
  assetFile
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Determine next version number
    const count = await tx.designVersion.count({ where: { designId } });
    const versionNumber = count + 1;

    // 2. Record uploaded asset metadata
    const asset = await tx.designAsset.create({
      data: {
        companyId,
        projectId,
        assignmentId,
        uploadedById: designerUserId,
        name: assetFile.name,
        fileName: assetFile.fileName,
        mimeType: assetFile.mimeType,
        fileSize: BigInt(assetFile.size),
        storageKey: assetFile.storageKey,
        storageUrl: assetFile.storageUrl,
        width: assetFile.width,
        height: assetFile.height,
        version: versionNumber
      }
    });

    // 3. Create Design Version
    const version = await tx.designVersion.create({
      data: {
        companyId,
        designId,
        assignmentId,
        versionNumber,
        prototypeUrl,
        notes,
        status: 'IN_REVIEW',
        createdById: designerUserId
      }
    });

    // 4. Update assignment status to SUBMITTED
    await tx.designAssignment.update({
      where: { id: assignmentId },
      data: { status: 'SUBMITTED' }
    });

    return { version, asset };
  });
}
```

---

### Example 3: Interactive Review & Design Feedback Cycle

```javascript
// src/services/design/feedback.service.js
import { prisma } from '../../config/prisma.js';

export async function postDesignFeedback({ companyId, designId, assignmentId, authorUserId, message }) {
  return await prisma.designFeedback.create({
    data: {
      companyId,
      designId,
      assignmentId,
      authorId: authorUserId,
      message,
      status: 'OPEN'
    }
  });
}

export async function resolveDesignFeedback({ feedbackId }) {
  return await prisma.designFeedback.update({
    where: { id: feedbackId },
    data: {
      status: 'RESOLVED',
      resolvedAt: new Date()
    }
  });
}
```

---

### Example 4: Step 7 - Design Head Approval & Project Stage Progression

```javascript
// src/services/design/approval.service.js
import { prisma } from '../../config/prisma.js';

export async function approveScreenAssignment({ companyId, assignmentId, designHeadUserId }) {
  return await prisma.$transaction(async (tx) => {
    // 1. Mark Assignment as APPROVED and COMPLETED
    const assignment = await tx.designAssignment.update({
      where: { id: assignmentId },
      data: {
        status: 'APPROVED',
        completedAt: new Date()
      }
    });

    // 2. Check if all project screen assignments are approved
    const pendingCount = await tx.designAssignment.count({
      where: {
        projectId: assignment.projectId,
        status: { not: 'APPROVED' }
      }
    });

    let allCompleted = false;
    if (pendingCount === 0) {
      allCompleted = true;
      // Mark master designs approved
      await tx.design.updateMany({
        where: { projectId: assignment.projectId },
        data: { status: 'APPROVED' }
      });
    }

    return { assignment, allDesignsCompleted: allCompleted };
  });
}
```

---

## 📡 Frontend Integration Contract

### GET `/api/v1/projects/:projectId/designs`
**Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "des-01",
      "name": "Customer Checkout Screen Design Suite",
      "status": "IN_REVIEW",
      "currentVersion": 2,
      "prototypeUrl": "https://www.figma.com/file/xyz/Checkout-Flow",
      "assignedTo": {
        "id": "u-des-1",
        "name": "Elena UI"
      },
      "dueDate": "2026-09-22T00:00:00.000Z",
      "openFeedbackCount": 1
    }
  ]
}
```
