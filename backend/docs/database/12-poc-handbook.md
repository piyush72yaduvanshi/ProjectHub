# 🌐 Customer POC Portal & Auto-Generated Handbook Architecture

> Technical guide to Step 11 (Customer POC Portal), Public Token Hashes, Auto-Refresh Cycles, Access Audits, and Automated Handbook PDF Generation.

---

## 📋 Table of Contents

1. [Workflow & Infographic Mapping](#workflow--infographic-mapping)
2. [Domain Models & Schema](#domain-models--schema)
   - [ProjectPoc & PocVersion](#1-projectpoc--pocversion-models)
   - [PocApproval & PocAccessLog](#2-pocapproval--pocaccesslog-models)
   - [Handbook & HandbookVersion](#3-handbook--handbookversion-models)
   - [HandbookExport](#4-handbookexport-model)
3. [POC Security & Auto-Refresh State Machine](#poc-security--auto-refresh-state-machine)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: Step 11 - Generate Secure Customer POC Portal Link with Auto-Refresh](#example-1-step-11---generate-secure-customer-poc-portal-link-with-auto-refresh)
   - [Example 2: Public Client Portal Access & Access Log Audit](#example-2-public-client-portal-access--access-log-audit)
   - [Example 3: Manager Approval for POC Milestone Release](#example-3-manager-approval-for-poc-milestone-release)
   - [Example 4: Generate & Export Unified Project Handbook (PDF/HTML)](#example-4-generate--export-unified-project-handbook-pdfhtml)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🎯 Workflow & Infographic Mapping

In ProjectHub's 12-Step Lifecycle, **Customer POC & Handbook** bridge the internal development team with external stakeholders:
- **Step 11: Customer POC Portal**: A read-only, authenticated or token-secured portal (`ProjectPoc`) where external clients view milestone progress, approved screens, and stage status without exposing internal chat or developer tasks.
- **Auto-Refresh Cadence**: Features an automated refresh interval (`autoRefreshDays`: e.g., 3 or 7 days) where approved progress snapshots (`PocVersion`) auto-publish after manager approval.
- **Auto-Generated Handbook**: Compiles the published document sections, architecture diagrams, API specs, and QA signoff into a single deliverable document (`Handbook`) exported to PDF/HTML.

```mermaid
flowchart TD
    Comp[Published DocumentVersion] -->|Snapshots Progress| POCV[PocVersion]
    POCV -->|Manager Approves| Appr[PocApproval]
    Appr -->|Publishes Token| Link[Public Token Hash Portal]
    Link -->|Client Views| Audit[PocAccessLog: IP & User-Agent]

    Comp -->|Exports| HB[Handbook Engine]
    HB -->|Compiles| Export[HandbookExport: PDF / HTML in MinIO]
```

---

## 🏛️ Domain Models & Schema

### 1. ProjectPoc & PocVersion Models

**Purpose:** Master customer portal settings and historical snapshots of milestone releases.

```prisma
model ProjectPoc {
  id              String        @id @default(uuid()) @db.Uuid
  companyId       String        @db.Uuid
  projectId       String        @unique @db.Uuid
  status          POCStatus     @default(DRAFT)
  publicTokenHash String        @unique // SHA-256 hash of shareable access token
  expiresAt       DateTime?
  autoRefreshDays Int?          // e.g. 3 or 7 days
  lastPublishedAt DateTime?
  createdById     String        @db.Uuid
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  company         Company       @relation(fields: [companyId], references: [id])
  project         Project       @relation(fields: [projectId], references: [id], onDelete: Cascade)
  createdBy       User          @relation("PocCreator", fields: [createdById], references: [id])
  versions        PocVersion[]
  approvals       PocApproval[]
  accessLogs      PocAccessLog[]

  @@index([companyId])
  @@index([status])
  @@index([expiresAt])
  @@map("project_pocs")
}

model PocVersion {
  id                      String           @id @default(uuid()) @db.Uuid
  companyId               String           @db.Uuid
  pocId                   String           @db.Uuid
  versionNumber           Int
  snapshot                Json             // Sanitized client-facing JSON tree
  sourceDocumentVersionId String?          @db.Uuid
  generatedById           String           @db.Uuid
  isPublished             Boolean          @default(false)
  publishedAt             DateTime?
  createdAt               DateTime         @default(now())

  company                 Company          @relation(fields: [companyId], references: [id])
  poc                     ProjectPoc       @relation(fields: [pocId], references: [id], onDelete: Cascade)
  sourceDocumentVersion   DocumentVersion? @relation("PocVersionSourceDocument", fields: [sourceDocumentVersionId], references: [id], onDelete: SetNull)
  generatedBy             User             @relation("PocVersionGenerator", fields: [generatedById], references: [id])
  approvals               PocApproval[]

  @@unique([pocId, versionNumber])
  @@index([pocId])
  @@map("poc_versions")
}

enum POCStatus {
  DRAFT
  PENDING_APPROVAL
  APPROVED
  PUBLISHED
  REVOKED
  EXPIRED
  DISABLED
}
```

---

### 2. PocApproval & PocAccessLog Models

**Purpose:** Supervisor approval for customer visibility and security logs of every external hit.

```prisma
model PocApproval {
  id            String            @id @default(uuid()) @db.Uuid
  companyId     String            @db.Uuid
  pocId         String            @db.Uuid
  pocVersionId  String            @db.Uuid
  requestedById String            @db.Uuid
  reviewedById  String?           @db.Uuid // Manager
  status        PocApprovalStatus @default(PENDING)
  comments      String?
  requestedAt   DateTime          @default(now())
  reviewedAt    DateTime?

  company       Company           @relation(fields: [companyId], references: [id])
  poc           ProjectPoc        @relation(fields: [pocId], references: [id], onDelete: Cascade)
  pocVersion    PocVersion        @relation(fields: [pocVersionId], references: [id], onDelete: Cascade)
  requestedBy   User              @relation("PocApprovalRequester", fields: [requestedById], references: [id])
  reviewedBy    User?             @relation("PocApprovalReviewer", fields: [reviewedById], references: [id], onDelete: SetNull)

  @@index([pocId])
  @@index([pocVersionId])
  @@map("poc_approvals")
}

model PocAccessLog {
  id           String     @id @default(uuid()) @db.Uuid
  companyId    String     @db.Uuid
  pocId        String     @db.Uuid
  pocVersionId String?    @db.Uuid
  ipAddress    String?
  userAgent    String?
  accessedAt   DateTime   @default(now())
  success      Boolean    @default(true)

  company      Company    @relation(fields: [companyId], references: [id])
  poc          ProjectPoc @relation(fields: [pocId], references: [id], onDelete: Cascade)

  @@index([pocId, accessedAt])
  @@map("poc_access_logs")
}

enum PocApprovalStatus {
  PENDING
  APPROVED
  REJECTED
}
```

---

### 3. Handbook & HandbookVersion Models

**Purpose:** One formatted project handbook compiling the end-to-end specification.

```prisma
model Handbook {
  id             String            @id @default(uuid()) @db.Uuid
  companyId      String            @db.Uuid
  projectId      String            @unique @db.Uuid
  title          String
  currentVersion Int               @default(1)
  status         HandbookStatus    @default(GENERATING)
  createdById    String            @db.Uuid
  createdAt      DateTime          @default(now())
  updatedAt      DateTime          @updatedAt

  company        Company           @relation(fields: [companyId], references: [id])
  project        Project           @relation(fields: [projectId], references: [id], onDelete: Cascade)
  createdBy      User              @relation("HandbookCreator", fields: [createdById], references: [id])
  versions       HandbookVersion[]
  exports        HandbookExport[]

  @@index([companyId])
  @@map("handbooks")
}

model HandbookVersion {
  id                      String           @id @default(uuid()) @db.Uuid
  companyId               String           @db.Uuid
  handbookId              String           @db.Uuid
  versionNumber           Int
  sourceDocumentVersionId String           @db.Uuid
  content                 Json?
  status                  HandbookStatus   @default(GENERATING)
  generatedById           String           @db.Uuid
  generatedAt             DateTime         @default(now())
  publishedAt             DateTime?

  company                 Company          @relation(fields: [companyId], references: [id])
  handbook                Handbook         @relation(fields: [handbookId], references: [id], onDelete: Cascade)
  sourceDocumentVersion   DocumentVersion  @relation("HandbookVersionSourceDocument", fields: [sourceDocumentVersionId], references: [id])
  generatedBy             User             @relation("HandbookVersionGenerator", fields: [generatedById], references: [id])
  exports                 HandbookExport[]

  @@unique([handbookId, versionNumber])
  @@index([handbookId])
  @@map("handbook_versions")
}

enum HandbookStatus {
  GENERATING
  READY
  PUBLISHED
  FAILED
  ARCHIVED
}
```

---

### 4. HandbookExport Model

**Purpose:** File export records (PDF, HTML, DOCX) uploaded to MinIO S3 storage.

```prisma
model HandbookExport {
  id                 String          @id @default(uuid()) @db.Uuid
  companyId          String          @db.Uuid
  handbookId         String          @db.Uuid
  versionId          String          @db.Uuid
  format             HandbookFormat
  audience           String?         // "CLIENT", "INTERNAL", "EXECUTIVE"
  visibilitySnapshot Json?
  fileId             String?         @db.Uuid // Linked FileAsset
  generatedById      String          @db.Uuid
  createdAt          DateTime        @default(now())

  company            Company         @relation(fields: [companyId], references: [id])
  handbook           Handbook        @relation(fields: [handbookId], references: [id])
  version            HandbookVersion @relation(fields: [versionId], references: [id])
  file               FileAsset?      @relation(fields: [fileId], references: [id], onDelete: SetNull)
  generatedBy        User            @relation("HandbookExportGenerator", fields: [generatedById], references: [id])

  @@index([handbookId])
  @@index([versionId])
  @@map("handbook_exports")
}

enum HandbookFormat {
  PDF
  DOCX
  HTML
}
```

---

## 💻 Backend Implementation Examples

### Example 1: Step 11 - Generate Secure Customer POC Portal Link with Auto-Refresh

```javascript
// src/services/poc/pocGeneration.service.js
import crypto from 'crypto';
import { prisma } from '../../config/prisma.js';

export async function createOrRefreshProjectPoc({
  companyId,
  projectId,
  creatorUserId,
  autoRefreshDays = 7,
  validDays = 30
}) {
  return await prisma.$transaction(async (tx) => {
    // Generate secure random token and SHA-256 hash
    const rawToken = crypto.randomBytes(32).toString('hex');
    const publicTokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const expiresAt = new Date(Date.now() + validDays * 86400000);

    const poc = await tx.projectPoc.upsert({
      where: { projectId },
      update: {
        publicTokenHash,
        expiresAt,
        autoRefreshDays,
        status: 'PUBLISHED',
        lastPublishedAt: new Date()
      },
      create: {
        companyId,
        projectId,
        publicTokenHash,
        expiresAt,
        autoRefreshDays,
        status: 'PUBLISHED',
        lastPublishedAt: new Date(),
        createdById: creatorUserId
      }
    });

    return {
      poc,
      shareableUrl: `https://app.projecthub.io/poc/${rawToken}`
    };
  });
}
```

---

### Example 2: Public Client Portal Access & Access Log Audit

```javascript
// src/services/poc/pocAccess.service.js
import crypto from 'crypto';
import { prisma } from '../../config/prisma.js';

export async function verifyAndFetchPocPortal({ rawToken, ipAddress, userAgent }) {
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  const poc = await prisma.projectPoc.findUnique({
    where: { publicTokenHash: tokenHash },
    include: {
      project: {
        select: {
          name: true,
          code: true,
          stage: true,
          status: true
        }
      },
      versions: {
        where: { isPublished: true },
        orderBy: { versionNumber: 'desc' },
        take: 1
      }
    }
  });

  const now = new Date();
  const isValid = poc && poc.status === 'PUBLISHED' && (!poc.expiresAt || poc.expiresAt > now);

  if (poc) {
    // Log access
    await prisma.pocAccessLog.create({
      data: {
        companyId: poc.companyId,
        pocId: poc.id,
        pocVersionId: poc.versions[0]?.id || null,
        ipAddress,
        userAgent,
        success: Boolean(isValid)
      }
    });
  }

  if (!isValid) {
    throw new Error('This POC portal link is invalid, revoked, or expired.');
  }

  return {
    project: poc.project,
    snapshot: poc.versions[0]?.snapshot || {}
  };
}
```

---

### Example 3: Manager Approval for POC Milestone Release

```javascript
// src/services/poc/pocApproval.service.js
import { prisma } from '../../config/prisma.js';

export async function approvePocVersionRelease({ approvalId, managerUserId, comments }) {
  return await prisma.$transaction(async (tx) => {
    const approval = await tx.pocApproval.update({
      where: { id: approvalId },
      data: {
        status: 'APPROVED',
        reviewedById: managerUserId,
        reviewedAt: new Date(),
        comments
      }
    });

    // Mark version as PUBLISHED
    await tx.pocVersion.update({
      where: { id: approval.pocVersionId },
      data: {
        isPublished: true,
        publishedAt: new Date()
      }
    });

    return approval;
  });
}
```

---

### Example 4: Generate & Export Unified Project Handbook (PDF/HTML)

```javascript
// src/services/handbook/handbookExport.service.js
import { prisma } from '../../config/prisma.js';

export async function exportHandbookToPdf({ companyId, handbookId, versionId, actorUserId, pdfFileId }) {
  return await prisma.handbookExport.create({
    data: {
      companyId,
      handbookId,
      versionId,
      format: 'PDF',
      audience: 'CLIENT',
      fileId: pdfFileId,
      generatedById: actorUserId
    }
  });
}
```

---

## 📡 Frontend Integration Contract

### GET `/api/v1/poc/:token`
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "project": {
      "name": "Cloud CRM Portal",
      "code": "PRJ-2026-001",
      "stage": "QA",
      "status": "ACTIVE"
    },
    "milestone": "Sprint 2 Deliverables Ready for Client Demonstration",
    "approvedScreens": [
      {
        "title": "Customer Dashboard",
        "url": "https://cdn.projecthub.io/assets/screen-01.png"
      }
    ]
  }
}
```
