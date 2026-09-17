# 🌐 Phase 11: Customer POC & Handbook Developer Guide

> **Step 11: Customer POC Portal, Public Token Hashes, Auto-Refresh Cycles, Access Audits, and Versioned Handbook PDF Exports.**

---

## 1. Objectives & Scope

Phase 11 implements the customer transparency and documentation export engine:
- External Customer POC portal: Read-only, zero-login public link secured by SHA-256 token hashes (`publicTokenHash`).
- Strict data quarantine: Customer POC displays approved progress milestones only; internal chat, queries, conflicts, and credentials are mathematically excluded.
- Auto-refresh approval: Scheduled refresh (e.g. 3 or 7 days) requires explicit Manager approval before going live.
- Access audit logging: Every client hit logs IP, user agent, and timestamp in `poc_access_logs`.
- Versioned Handbook engine: Merging published specifications into an exportable PDF/Word deliverable (`HandbookExport`).

---

## 2. Customer POC Security & Auto-Refresh Flow

```mermaid
sequenceDiagram
    autonumber
    actor Mgr as Manager
    actor Client as External Client
    participant API as Fastify API
    participant DB as PostgreSQL

    Mgr->>API: 1. POST /api/v1/poc/generate (Generate POC Token)
    API->>DB: Hash Token & Insert ProjectPoc (status: PUBLISHED)
    API-->>Mgr: Return Shareable Link (https://app.projecthub.io/poc/raw_token)

    Client->>API: 2. GET /api/v1/poc/:token (Client opens link)
    API->>API: Compute SHA-256 Hash of Token
    API->>DB: Query ProjectPoc by publicTokenHash
    API->>DB: Insert PocAccessLog (IP, User-Agent, Success)
    API-->>Client: Return Sanitized Milestone Snapshot

    Note over Mgr,API: Scheduled Auto-Refresh (e.g. Day 7)
    API->>DB: Generate New Milestone PocVersion (status: PENDING_APPROVAL)
    Mgr->>API: 3. PATCH /api/v1/poc/approvals/:id/approve (Manager Approves)
    API->>DB: Update PocVersion (isPublished: true)
    Client->>API: 4. Client Refreshes Page ➡️ Views Updated Milestone
```

---

## 3. Public POC Portal Access Controller

```javascript
// src/services/poc/pocPublicAccess.service.js
import crypto from 'crypto';
import { prisma } from '../../config/prisma.js';

export async function fetchCustomerPocSnapshot({ rawToken, ipAddress, userAgent }) {
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  const poc = await prisma.projectPoc.findUnique({
    where: { publicTokenHash: tokenHash },
    include: {
      project: {
        select: {
          id: true,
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

  // Record Audit Log
  if (poc) {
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
    const err = new Error('This Customer POC link is invalid, expired, or revoked.');
    err.statusCode = 404;
    throw err;
  }

  // Strictly sanitized customer payload (Zero internal leak)
  return {
    project: poc.project,
    snapshot: poc.versions[0]?.snapshot || {}
  };
}
```

---

## 4. Automated Handbook PDF Export Service

```javascript
// src/services/handbook/handbookExport.service.js
import { prisma } from '../../config/prisma.js';

export async function exportProjectHandbookToPdf({
  companyId,
  projectId,
  actorUserId,
  pdfFileId
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Fetch Handbook Master
    const handbook = await tx.handbook.findUniqueOrThrow({
      where: { projectId }
    });

    // 2. Fetch Latest Published Handbook Version
    const latestVersion = await tx.handbookVersion.findFirstOrThrow({
      where: { handbookId: handbook.id, status: 'PUBLISHED' },
      orderBy: { versionNumber: 'desc' }
    });

    // 3. Register Export File Asset
    const exportRecord = await tx.handbookExport.create({
      data: {
        companyId,
        handbookId: handbook.id,
        versionId: latestVersion.id,
        format: 'PDF',
        audience: 'CLIENT',
        fileId: pdfFileId,
        generatedById: actorUserId
      }
    });

    return exportRecord;
  });
}
```
