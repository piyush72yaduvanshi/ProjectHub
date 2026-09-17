# 📄 Collaborative Document Management Architecture

> Technical guide to Role-Based Document Sections, Multi-Authoring, Auto-Compilation, Verification, Locking, and Post-Publish Edit Requests.

---

## 📋 Table of Contents

1. [Workflow & Infographic Mapping](#workflow--infographic-mapping)
2. [Domain Models & Schema](#domain-models--schema)
   - [ProjectDocument](#1-projectdocument-model)
   - [DocumentVersion](#2-documentversion-model)
   - [DocumentSection](#3-documentsection-model)
   - [DocumentSectionVersion](#4-documentsectionversion-model)
   - [SectionSubmission & SectionReview](#5-sectionsubmission--sectionreview-models)
   - [SectionFeedback & SectionPermission](#6-sectionfeedback--sectionpermission-models)
   - [EditRequest](#7-editrequest-model)
3. [Documentation Lifecycle State Machine](#documentation-lifecycle-state-machine)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: Step 4 - Initialize Project Document & Scoped Sections](#example-1-step-4---initialize-project-document--scoped-sections)
   - [Example 2: Author Section Version with AI Metadata](#example-2-author-section-version-with-ai-metadata)
   - [Example 3: Submit & Team Lead Review Workflow](#example-3-submit--team-lead-review-workflow)
   - [Example 4: Step 5 - Auto-Compilation into Unified Document Version](#example-4-step-5---auto-compilation-into-unified-document-version)
   - [Example 5: Step 9 - Publish & Lock Document](#example-5-step-9---publish--lock-document)
   - [Example 6: Step 12 - Formal Post-Publish EditRequest Lifecycle](#example-6-step-12---formal-post-publish-editrequest-lifecycle)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🎯 Workflow & Infographic Mapping

In ProjectHub, documentation is not a single static file—it is a **modular, multi-contributor specification engine**:
- **Step 4: Collaborative Documentation**: Backend dev writes `BACKEND` & `DATABASE` sections, Frontend dev writes `FRONTEND` section, QA writes `QA` scope—all assisted by LLMs.
- **Step 5: Auto-Compilation**: When section versions are approved, the system merges all sections in defined `sortOrder` into one compiled document version (`DocumentVersion.compiledContent`).
- **Step 8 & 9: Verification, Publish & Lock**: Dev Head reviews compiled handbook. Upon publish, all sections lock (`isLocked = true`) and role-based visibility is finalized.
- **Step 12: Post-Publish Changes**: Any modification after lock must go through an `EditRequest`. Once approved, the target section unlocks for a new revision.

```mermaid
flowchart TD
    subgraph Step 4: Multi-Authoring
        FE[Frontend Dev] -->|Writes| SecFE[Section: FRONTEND]
        BE[Backend Dev] -->|Writes| SecBE[Section: BACKEND]
        QA[QA Tester] -->|Writes| SecQA[Section: QA]
    end

    SecFE --> SubFE[SectionSubmission]
    SecBE --> SubBE[SectionSubmission]
    SecQA --> SubQA[SectionSubmission]

    SubFE --> Rev[Team Lead / Dev Head Review]
    SubBE --> Rev
    SubQA --> Rev

    Rev -->|All Approved| Step5[Step 5: Auto-Compilation]
    Step5 --> Comp[DocumentVersion: Compiled Content]
    Comp --> Step9[Step 9: Publish & Lock]
    Step9 --> Lock[Document & Sections LOCKED]

    Lock -->|Change Required| Step12[Step 12: EditRequest]
    Step12 -->|Approved by TL| Unlock[Section Temporarily Unlocked]
```

---

## 🏛️ Domain Models & Schema

### 1. ProjectDocument Model

**Purpose:** Master document container (1:1 with Project) representing the official project specification.

```prisma
model ProjectDocument {
  id                   String         @id @default(uuid()) @db.Uuid
  companyId            String         @db.Uuid
  projectId            String         @unique @db.Uuid
  title                String
  status               DocumentStatus @default(DRAFT)
  currentVersionNumber Int            @default(1)
  createdById          String         @db.Uuid
  publishedById        String?        @db.Uuid
  publishedVersionId   String?        @unique @db.Uuid
  lockedById           String?        @db.Uuid
  lockedAt             DateTime?
  publishedAt          DateTime?
  createdAt            DateTime       @default(now())
  updatedAt            DateTime       @updatedAt
  deletedAt            DateTime?

  company          Company           @relation(fields: [companyId], references: [id], onDelete: Cascade)
  project          Project           @relation(fields: [projectId], references: [id], onDelete: Cascade)
  createdBy        User              @relation("DocumentCreator", fields: [createdById], references: [id])
  publishedBy      User?             @relation("DocumentPublisher", fields: [publishedById], references: [id], onDelete: SetNull)
  lockedBy         User?             @relation("DocumentLocker", fields: [lockedById], references: [id], onDelete: SetNull)
  publishedVersion DocumentVersion?  @relation("PublishedDocumentVersion", fields: [publishedVersionId], references: [id], onDelete: SetNull)

  versions         DocumentVersion[]
  sections         DocumentSection[]
  editRequests     EditRequest[]

  @@index([companyId])
  @@index([projectId])
  @@index([companyId, status])
  @@map("project_documents")
}

enum DocumentStatus {
  DRAFT
  IN_REVIEW
  VERIFIED
  PUBLISHED
  LOCKED
  ARCHIVED
}
```

---

### 2. DocumentVersion Model

**Purpose:** Snapshot of a compiled specification ready for verification, POC export, or handbook generation.

```prisma
model DocumentVersion {
  id              String                @id @default(uuid()) @db.Uuid
  companyId       String                @db.Uuid
  documentId      String                @db.Uuid
  versionNumber   Int
  status          DocumentVersionStatus @default(DRAFT)
  changeSummary   String?
  compiledContent Json?                 // Merged JSON tree of all approved sections
  createdById     String                @db.Uuid
  verifiedById    String?               @db.Uuid
  verifiedAt      DateTime?
  publishedAt     DateTime?
  createdAt       DateTime              @default(now())

  company         Company               @relation(fields: [companyId], references: [id])
  document        ProjectDocument       @relation(fields: [documentId], references: [id], onDelete: Cascade)
  publishedFor    ProjectDocument?      @relation("PublishedDocumentVersion")
  createdBy       User                  @relation("DocumentVersionCreator", fields: [createdById], references: [id])
  verifiedBy      User?                 @relation("DocumentVersionVerifier", fields: [verifiedById], references: [id])

  sectionVersions DocumentSectionVersion[]
  sectionReviews  SectionReview[]
  pocVersions     PocVersion[]          @relation("PocVersionSourceDocument")
  handbookVersions HandbookVersion[]    @relation("HandbookVersionSourceDocument")

  @@unique([documentId, versionNumber])
  @@index([companyId])
  @@index([documentId])
  @@map("document_versions")
}

enum DocumentVersionStatus {
  DRAFT
  IN_REVIEW
  APPROVED
  PUBLISHED
  SUPERSEDED
  ARCHIVED
}
```

---

### 3. DocumentSection Model

**Purpose:** Modular section allocated to specific domain engineers (Frontend, Backend, Database, QA).

```prisma
model DocumentSection {
  id                   String                @id @default(uuid()) @db.Uuid
  companyId            String                @db.Uuid
  documentId           String                @db.Uuid
  projectId            String                @db.Uuid
  sectionKey           String                // "OVERVIEW", "FRONTEND", "BACKEND", "API", "QA"
  type                 DocumentSectionType
  title                String
  ownerId              String                @db.Uuid // Responsible engineer
  status               DocumentSectionStatus @default(DRAFT)
  sortOrder            Int                   @default(0)
  isLocked             Boolean               @default(false)
  lockedAt             DateTime?
  currentVersionNumber Int                   @default(1)
  createdAt            DateTime              @default(now())
  updatedAt            DateTime              @updatedAt
  deletedAt            DateTime?

  company              Company               @relation(fields: [companyId], references: [id])
  document             ProjectDocument       @relation(fields: [documentId], references: [id], onDelete: Cascade)
  project              Project               @relation(fields: [projectId], references: [id], onDelete: Cascade)
  owner                User                  @relation("DocumentSectionOwner", fields: [ownerId], references: [id])

  versions             DocumentSectionVersion[]
  submissions          SectionSubmission[]
  reviews              SectionReview[]
  editRequests         EditRequest[]
  sectionPermissions   SectionPermission[]
  sectionFeedback      SectionFeedback[]
  queries              Query[]
  conflicts            Conflict[]
  designs              Design[]

  @@unique([documentId, sectionKey])
  @@index([companyId])
  @@index([projectId])
  @@index([ownerId])
  @@index([documentId, sortOrder])
  @@map("document_sections")
}

enum DocumentSectionType {
  OVERVIEW
  REQUIREMENTS
  BUSINESS
  UI_UX
  FRONTEND
  BACKEND
  API
  DATABASE
  QA
  DEPLOYMENT
  RELEASE
  CUSTOM
}

enum DocumentSectionStatus {
  DRAFT
  IN_REVIEW
  APPROVED
  PUBLISHED
  LOCKED
  REJECTED
}
```

---

### 4. DocumentSectionVersion Model

**Purpose:** Version history of a section’s rich text/markdown content, tracking author and AI contribution.

```prisma
model DocumentSectionVersion {
  id                String          @id @default(uuid()) @db.Uuid
  companyId         String          @db.Uuid
  sectionId         String          @db.Uuid
  documentVersionId String          @db.Uuid
  versionNumber     Int
  content           Json            // Rich text Delta / AST or Markdown JSON
  plainText         String?
  contentHash       String?
  isAiGenerated     Boolean         @default(false)
  aiMetadata        Json?           // Model name, prompt tokens, completion tokens
  createdById       String          @db.Uuid
  createdAt         DateTime        @default(now())

  company           Company         @relation(fields: [companyId], references: [id])
  section           DocumentSection @relation(fields: [sectionId], references: [id], onDelete: Cascade)
  documentVersion   DocumentVersion @relation(fields: [documentVersionId], references: [id], onDelete: Cascade)
  createdBy         User            @relation("DocumentSectionVersionCreator", fields: [createdById], references: [id])

  submissions       SectionSubmission[]
  reviews           SectionReview[]

  @@unique([sectionId, versionNumber])
  @@unique([documentVersionId, sectionId])
  @@index([sectionId])
  @@map("document_section_versions")
}
```

---

### 5. SectionSubmission & SectionReview Models

**Purpose:** Approval lifecycle where a contributor formally hands over their section to a Team Lead.

```prisma
model SectionSubmission {
  id               String                 @id @default(uuid()) @db.Uuid
  companyId        String                 @db.Uuid
  sectionId        String                 @db.Uuid
  sectionVersionId String                 @db.Uuid
  submittedById    String                 @db.Uuid
  status           SubmissionStatus       @default(SUBMITTED)
  notes            String?
  submittedAt      DateTime               @default(now())
  decidedAt        DateTime?

  company          Company                @relation(fields: [companyId], references: [id])
  section          DocumentSection        @relation(fields: [sectionId], references: [id], onDelete: Cascade)
  sectionVersion   DocumentSectionVersion @relation(fields: [sectionVersionId], references: [id])
  submittedBy      User                   @relation("SectionSubmitter", fields: [submittedById], references: [id])

  @@index([sectionId])
  @@map("section_submissions")
}

model SectionReview {
  id                String                 @id @default(uuid()) @db.Uuid
  companyId         String                 @db.Uuid
  sectionId         String                 @db.Uuid
  sectionVersionId  String                 @db.Uuid
  documentVersionId String                 @db.Uuid
  reviewerId        String                 @db.Uuid
  status            ReviewStatus           @default(PENDING)
  decision          ReviewDecision         @default(PENDING)
  reason            String?
  reviewedAt        DateTime?
  createdAt         DateTime               @default(now())
  updatedAt         DateTime               @updatedAt

  company           Company                @relation(fields: [companyId], references: [id])
  section           DocumentSection        @relation(fields: [sectionId], references: [id], onDelete: Cascade)
  sectionVersion    DocumentSectionVersion @relation(fields: [sectionVersionId], references: [id])
  documentVersion   DocumentVersion        @relation(fields: [documentVersionId], references: [id], onDelete: Cascade)
  reviewer          User                   @relation("SectionReviewer", fields: [reviewerId], references: [id])

  @@index([sectionId])
  @@index([reviewerId])
  @@map("section_reviews")
}

enum ReviewDecision {
  PENDING
  APPROVED
  REJECTED
  CHANGES_REQUESTED
}
```

---

### 6. SectionFeedback & SectionPermission Models

**Purpose:** In-line feedback from Team Leads and granular section-level access overrides.

```prisma
model SectionFeedback {
  id               String                 @id @default(uuid()) @db.Uuid
  companyId        String                 @db.Uuid
  projectId        String                 @db.Uuid
  sectionId        String                 @db.Uuid
  sectionVersionId String?                @db.Uuid
  createdById      String                 @db.Uuid
  message          String
  resolved         Boolean                @default(false)
  resolvedById     String?                @db.Uuid
  resolvedAt       DateTime?
  createdAt        DateTime               @default(now())
  updatedAt        DateTime               @updatedAt

  company          Company                @relation(fields: [companyId], references: [id])
  project          Project                @relation(fields: [projectId], references: [id], onDelete: Cascade)
  section          DocumentSection        @relation(fields: [sectionId], references: [id], onDelete: Cascade)
  sectionVersion   DocumentSectionVersion? @relation(fields: [sectionVersionId], references: [id])
  createdBy        User                   @relation("SectionFeedbackCreator", fields: [createdById], references: [id])
  resolvedBy       User?                  @relation("SectionFeedbackResolver", fields: [resolvedById], references: [id])

  @@index([sectionId])
  @@map("section_feedback")
}

model SectionPermission {
  id        String           @id @default(uuid()) @db.Uuid
  companyId String           @db.Uuid
  sectionId String           @db.Uuid
  userId    String?          @db.Uuid
  roleId    String?          @db.Uuid
  access    PermissionAccess
  createdAt DateTime         @default(now())

  company   Company          @relation(fields: [companyId], references: [id], onDelete: Cascade)
  section   DocumentSection  @relation(fields: [sectionId], references: [id], onDelete: Cascade)
  user      User?            @relation("SectionPermissionUser", fields: [userId], references: [id], onDelete: Cascade)
  role      Role?            @relation(fields: [roleId], references: [id], onDelete: Cascade)

  @@map("section_permissions")
}
```

---

### 7. EditRequest Model

**Purpose:** Strict change management governance once a document has been locked and published.

```prisma
model EditRequest {
  id              String            @id @default(uuid()) @db.Uuid
  companyId       String            @db.Uuid
  projectId       String            @db.Uuid
  documentId      String            @db.Uuid
  sectionId       String            @db.Uuid
  requestedById   String            @db.Uuid
  approvedById    String?           @db.Uuid
  status          EditRequestStatus @default(PENDING)
  reason          String
  requestedAt     DateTime          @default(now())
  approvedAt      DateTime?
  rejectedAt      DateTime?
  completedAt     DateTime?
  rejectionReason String?
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  company         Company           @relation(fields: [companyId], references: [id])
  project         Project           @relation(fields: [projectId], references: [id])
  document        ProjectDocument   @relation(fields: [documentId], references: [id])
  section         DocumentSection   @relation(fields: [sectionId], references: [id])
  requestedBy     User              @relation("EditRequestRequester", fields: [requestedById], references: [id])
  approvedBy      User?             @relation("EditRequestApprover", fields: [approvedById], references: [id])

  @@index([projectId])
  @@index([sectionId])
  @@index([status])
  @@map("edit_requests")
}

enum EditRequestStatus {
  PENDING
  APPROVED
  REJECTED
  COMPLETED
}
```

---

## 💻 Backend Implementation Examples

### Example 1: Step 4 - Initialize Project Document & Scoped Sections

```javascript
// src/services/document/documentInit.service.js
import { prisma } from '../../config/prisma.js';

export async function initializeProjectDocumentation({
  companyId,
  projectId,
  actorUserId,
  leadBackendDevId,
  leadFrontendDevId,
  qaDevId
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Create ProjectDocument
    const document = await tx.projectDocument.create({
      data: {
        companyId,
        projectId,
        title: 'Project Architecture & Technical Specification',
        status: 'DRAFT',
        createdById: actorUserId
      }
    });

    // 2. Create Initial Version (v1)
    const initialVersion = await tx.documentVersion.create({
      data: {
        companyId,
        documentId: document.id,
        versionNumber: 1,
        status: 'DRAFT',
        changeSummary: 'Initial document draft',
        createdById: actorUserId
      }
    });

    // 3. Define Standard Sections with Assigned Owners
    const defaultSections = [
      { key: 'OVERVIEW', title: 'Project Overview & Objectives', type: 'OVERVIEW', sortOrder: 1, ownerId: actorUserId },
      { key: 'REQUIREMENTS', title: 'Functional & Non-Functional Requirements', type: 'REQUIREMENTS', sortOrder: 2, ownerId: actorUserId },
      { key: 'UI_UX', title: 'User Interface & Experience Guidelines', type: 'UI_UX', sortOrder: 3, ownerId: leadFrontendDevId },
      { key: 'FRONTEND', title: 'Frontend Architecture & Components', type: 'FRONTEND', sortOrder: 4, ownerId: leadFrontendDevId },
      { key: 'BACKEND', title: 'Backend APIs & Business Logic', type: 'BACKEND', sortOrder: 5, ownerId: leadBackendDevId },
      { key: 'DATABASE', title: 'Database Schema & Data Model', type: 'DATABASE', sortOrder: 6, ownerId: leadBackendDevId },
      { key: 'QA', title: 'Testing Plan & Acceptance Criteria', type: 'QA', sortOrder: 7, ownerId: qaDevId }
    ];

    for (const sec of defaultSections) {
      const section = await tx.documentSection.create({
        data: {
          companyId,
          documentId: document.id,
          projectId,
          sectionKey: sec.key,
          type: sec.type,
          title: sec.title,
          sortOrder: sec.sortOrder,
          ownerId: sec.ownerId,
          status: 'DRAFT'
        }
      });

      // Initialize empty draft section version linked to v1
      await tx.documentSectionVersion.create({
        data: {
          companyId,
          sectionId: section.id,
          documentVersionId: initialVersion.id,
          versionNumber: 1,
          content: { type: 'doc', content: [] },
          plainText: '',
          createdById: sec.ownerId
        }
      });
    }

    return document;
  });
}
```

---

### Example 2: Author Section Version with AI Metadata

```javascript
// src/services/document/sectionAuthoring.service.js
import { prisma } from '../../config/prisma.js';

export async function saveSectionVersion({
  companyId,
  sectionId,
  content,
  plainText,
  authorUserId,
  isAiGenerated = false,
  aiMetadata = null
}) {
  return await prisma.$transaction(async (tx) => {
    const section = await tx.documentSection.findUniqueOrThrow({
      where: { id: sectionId }
    });

    if (section.isLocked) {
      throw new Error('This section is locked. Please submit an Edit Request to make changes.');
    }

    // Get current active document version
    const document = await tx.projectDocument.findUniqueOrThrow({
      where: { id: section.documentId },
      include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } }
    });

    const currentDocVersion = document.versions[0];
    const newVersionNum = section.currentVersionNumber + 1;

    // Create new section version
    const sectionVersion = await tx.documentSectionVersion.create({
      data: {
        companyId,
        sectionId: section.id,
        documentVersionId: currentDocVersion.id,
        versionNumber: newVersionNum,
        content,
        plainText,
        isAiGenerated,
        aiMetadata,
        createdById: authorUserId
      }
    });

    // Update section metadata
    await tx.documentSection.update({
      where: { id: section.id },
      data: {
        currentVersionNumber: newVersionNum,
        status: 'DRAFT',
        updatedAt: new Date()
      }
    });

    return sectionVersion;
  });
}
```

---

### Example 3: Submit & Team Lead Review Workflow

```javascript
// src/services/document/sectionReview.service.js
import { prisma } from '../../config/prisma.js';

// Contributor submits section for review
export async function submitSectionForReview({ companyId, sectionId, sectionVersionId, submitterUserId, notes }) {
  return await prisma.$transaction(async (tx) => {
    const submission = await tx.sectionSubmission.create({
      data: {
        companyId,
        sectionId,
        sectionVersionId,
        submittedById: submitterUserId,
        status: 'SUBMITTED',
        notes
      }
    });

    await tx.documentSection.update({
      where: { id: sectionId },
      data: { status: 'IN_REVIEW' }
    });

    return submission;
  });
}

// Team Lead approves or rejects
export async function reviewSectionSubmission({
  companyId,
  submissionId,
  reviewerUserId,
  decision, // "APPROVED" or "CHANGES_REQUESTED"
  reason
}) {
  return await prisma.$transaction(async (tx) => {
    const submission = await tx.sectionSubmission.findUniqueOrThrow({
      where: { id: submissionId },
      include: { sectionVersion: true }
    });

    // Record review decision
    await tx.sectionReview.create({
      data: {
        companyId,
        sectionId: submission.sectionId,
        sectionVersionId: submission.sectionVersionId,
        documentVersionId: submission.sectionVersion.documentVersionId,
        reviewerId: reviewerUserId,
        status: 'COMPLETED',
        decision,
        reason,
        reviewedAt: new Date()
      }
    });

    // Update submission
    await tx.sectionSubmission.update({
      where: { id: submissionId },
      data: {
        status: decision === 'APPROVED' ? 'ACCEPTED' : 'REJECTED',
        decidedAt: new Date()
      }
    });

    // Update Section Status
    await tx.documentSection.update({
      where: { id: submission.sectionId },
      data: {
        status: decision === 'APPROVED' ? 'APPROVED' : 'REJECTED'
      }
    });
  });
}
```

---

### Example 4: Step 5 - Auto-Compilation into Unified Document Version

```javascript
// src/services/document/autoCompilation.service.js
import { prisma } from '../../config/prisma.js';

export async function compileDocumentVersion({ companyId, documentId, actorUserId }) {
  return await prisma.$transaction(async (tx) => {
    const document = await tx.projectDocument.findUniqueOrThrow({
      where: { id: documentId },
      include: {
        sections: {
          orderBy: { sortOrder: 'asc' },
          include: {
            versions: { orderBy: { versionNumber: 'desc' }, take: 1 }
          }
        }
      }
    });

    // Verify all required sections are APPROVED
    const unapproved = document.sections.filter(s => s.status !== 'APPROVED');
    if (unapproved.length > 0) {
      throw new Error(`Cannot compile document. ${unapproved.length} sections are not yet approved.`);
    }

    // Auto-merge sections into single unified structure
    const compiledContent = {
      compiledAt: new Date(),
      title: document.title,
      sections: document.sections.map(s => ({
        key: s.sectionKey,
        title: s.title,
        sortOrder: s.sortOrder,
        content: s.versions[0]?.content || null
      }))
    };

    const newVersionNumber = document.currentVersionNumber + 1;

    const compiledVersion = await tx.documentVersion.create({
      data: {
        companyId,
        documentId: document.id,
        versionNumber: newVersionNumber,
        status: 'APPROVED',
        changeSummary: 'Auto-compiled verified version from approved sections',
        compiledContent,
        createdById: actorUserId,
        verifiedById: actorUserId,
        verifiedAt: new Date()
      }
    });

    await tx.projectDocument.update({
      where: { id: document.id },
      data: {
        currentVersionNumber: newVersionNumber,
        status: 'VERIFIED'
      }
    });

    return compiledVersion;
  });
}
```

---

### Example 5: Step 9 - Publish & Lock Document

```javascript
// src/services/document/publishLock.service.js
import { prisma } from '../../config/prisma.js';

export async function publishAndLockDocument({ companyId, documentId, publisherUserId }) {
  return await prisma.$transaction(async (tx) => {
    const document = await tx.projectDocument.findUniqueOrThrow({
      where: { id: documentId },
      include: {
        versions: { where: { status: 'APPROVED' }, orderBy: { versionNumber: 'desc' }, take: 1 }
      }
    });

    const targetVersion = document.versions[0];
    if (!targetVersion) {
      throw new Error('No verified document version available to publish');
    }

    const now = new Date();

    // 1. Lock all sections
    await tx.documentSection.updateMany({
      where: { documentId: document.id },
      data: {
        isLocked: true,
        lockedAt: now,
        status: 'LOCKED'
      }
    });

    // 2. Mark version PUBLISHED
    await tx.documentVersion.update({
      where: { id: targetVersion.id },
      data: { status: 'PUBLISHED', publishedAt: now }
    });

    // 3. Mark ProjectDocument LOCKED and PUBLISHED
    const publishedDoc = await tx.projectDocument.update({
      where: { id: document.id },
      data: {
        status: 'LOCKED',
        publishedById: publisherUserId,
        publishedVersionId: targetVersion.id,
        publishedAt: now,
        lockedById: publisherUserId,
        lockedAt: now
      }
    });

    return publishedDoc;
  });
}
```

---

### Example 6: Step 12 - Formal Post-Publish EditRequest Lifecycle

```javascript
// src/services/document/editRequest.service.js
import { prisma } from '../../config/prisma.js';

// 1. Request changes on locked section
export async function createEditRequest({ companyId, projectId, documentId, sectionId, requesterUserId, reason }) {
  return await prisma.editRequest.create({
    data: {
      companyId,
      projectId,
      documentId,
      sectionId,
      requestedById: requesterUserId,
      reason,
      status: 'PENDING'
    }
  });
}

// 2. Dev Head / TL approves edit request -> unlocks target section
export async function approveEditRequest({ editRequestId, approverUserId }) {
  return await prisma.$transaction(async (tx) => {
    const editReq = await tx.editRequest.findUniqueOrThrow({
      where: { id: editRequestId }
    });

    // Mark edit request approved
    await tx.editRequest.update({
      where: { id: editRequestId },
      data: {
        status: 'APPROVED',
        approvedById: approverUserId,
        approvedAt: new Date()
      }
    });

    // Unlock section for editing
    await tx.documentSection.update({
      where: { id: editReq.sectionId },
      data: {
        isLocked: false,
        lockedAt: null,
        status: 'DRAFT'
      }
    });

    return { message: 'Section unlocked for editing under approved Edit Request' };
  });
}
```

---

## 📡 Frontend Integration Contract

### GET `/api/v1/projects/:projectId/document`
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "documentId": "a1b2c3d4-4444-5555-6666-777777777777",
    "title": "Project Architecture & Technical Specification",
    "status": "LOCKED",
    "currentVersion": 2,
    "isLocked": true,
    "sections": [
      {
        "id": "sec-001",
        "key": "BACKEND",
        "title": "Backend APIs & Business Logic",
        "status": "LOCKED",
        "isLocked": true,
        "owner": {
          "id": "u-dev-1",
          "name": "Backend Lead"
        },
        "hasPendingEditRequest": false
      }
    ]
  }
}
```
