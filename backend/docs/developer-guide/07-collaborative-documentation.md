# 📄 Phase 7: Collaborative Documentation & AI Engine Developer Guide

> **Step 4: Collaborative Documentation, AI Assistant Integration, Step 5: Auto-Compilation, Step 9: Publish & Lock, and Step 12: Post-Publish Edit Requests.**

---

## 1. Objectives & Scope

Phase 7 builds the core intellectual property of ProjectHub:
- Scoped multi-author sections: Frontend dev writes `FRONTEND`, Backend dev writes `BACKEND`/`DATABASE`/`API`, QA writes `QA`.
- Scoped AI Assistant: LLM drafting/expanding/cleaning strictly bounded to the user's authorized section.
- Automatic compilation: Merging all approved sections in sequence into a unified `DocumentVersion.compiledContent`.
- Permanent locking on publish: Transitioning all sections to `LOCKED`.
- Post-publish change governance: Controlled unlocking via formally approved `EditRequest`.

---

## 2. Documentation State Machine & Auto-Compilation Flow

```mermaid
flowchart TD
    subgraph Multi-Authoring
        SecFE[Section: FRONTEND] --> SubFE[Submit Section]
        SecBE[Section: BACKEND] --> SubBE[Submit Section]
        SecQA[Section: QA] --> SubQA[Submit Section]
    end

    SubFE --> ReviewFE[TL / Dev Head Review]
    SubBE --> ReviewBE[TL / Dev Head Review]
    SubQA --> ReviewQA[TL / Dev Head Review]

    ReviewFE -- Approved --> CheckAll{All Sections Approved?}
    ReviewBE -- Approved --> CheckAll
    ReviewQA -- Approved --> CheckAll

    CheckAll -- Yes --> AutoMerge[Step 5: Auto-Compilation Engine]
    AutoMerge --> CompVersion[Compiled DocumentVersion v1]
    
    CompVersion --> Step8[Step 8: Final Verification Audit]
    Step8 --> Step9[Step 9: Publish & Lock]
    Step9 --> LockedState[Document & Sections LOCKED]

    LockedState --> EditReq[Step 12: Post-Publish EditRequest]
    EditReq --> ApproverReview{TL / Manager Approval?}
    ApproverReview -- Yes --> Unlock[Section Temporarily Unlocked for v2 Edit]
```

---

## 3. Optimistic Locking & Version Authoring Service

```javascript
// src/services/document/sectionAuthoring.service.js
import { prisma } from '../../config/prisma.js';

export async function saveSectionDraft({
  companyId,
  sectionId,
  content,
  plainText,
  authorUserId,
  baseVersionNumber // Client's current version
}) {
  return await prisma.$transaction(async (tx) => {
    const section = await tx.documentSection.findFirstOrThrow({
      where: { id: sectionId, companyId }
    });

    if (section.isLocked) {
      throw new Error('Section is locked. Please submit an Edit Request to modify.');
    }

    // Optimistic Concurrency Check
    if (section.currentVersionNumber !== baseVersionNumber) {
      const conflictError = new Error('Concurrent edit detected. Your document version is out of date.');
      conflictError.statusCode = 409;
      throw conflictError;
    }

    // Fetch active document version
    const doc = await tx.projectDocument.findUniqueOrThrow({
      where: { id: section.documentId },
      include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } }
    });
    const activeDocVersion = doc.versions[0];

    const nextVersionNum = section.currentVersionNumber + 1;

    // Create append-only section version
    const sectionVersion = await tx.documentSectionVersion.create({
      data: {
        companyId,
        sectionId: section.id,
        documentVersionId: activeDocVersion.id,
        versionNumber: nextVersionNum,
        content,
        plainText,
        createdById: authorUserId
      }
    });

    // Update section current version pointer
    await tx.documentSection.update({
      where: { id: section.id },
      data: {
        currentVersionNumber: nextVersionNum,
        status: 'DRAFT',
        updatedAt: new Date()
      }
    });

    return sectionVersion;
  });
}
```

---

## 4. Auto-Compilation Service (Step 5)

```javascript
// src/services/document/compilation.service.js
import { prisma } from '../../config/prisma.js';

export async function compileApprovedDocument({ companyId, documentId, actorUserId }) {
  return await prisma.$transaction(async (tx) => {
    const document = await tx.projectDocument.findFirstOrThrow({
      where: { id: documentId, companyId },
      include: {
        sections: {
          orderBy: { sortOrder: 'asc' },
          include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } }
        }
      }
    });

    // Ensure all sections are APPROVED
    const unapproved = document.sections.filter(s => s.status !== 'APPROVED');
    if (unapproved.length > 0) {
      throw new Error(`Cannot compile: ${unapproved.length} sections are not yet approved.`);
    }

    // Auto-merge sections in sortOrder
    const compiledContent = {
      title: document.title,
      compiledAt: new Date(),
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
        changeSummary: 'Auto-compiled master specification',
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

## 5. Publish, Lock & Post-Publish Edit Request Service

```javascript
// src/services/document/publishAndEdit.service.js
import { prisma } from '../../config/prisma.js';

// Step 9: Publish & Lock
export async function publishAndLockDocument({ companyId, documentId, publisherUserId }) {
  return await prisma.$transaction(async (tx) => {
    const now = new Date();

    // Lock all sections
    await tx.documentSection.updateMany({
      where: { documentId, companyId },
      data: { isLocked: true, lockedAt: now, status: 'LOCKED' }
    });

    // Mark Document Locked and Published
    const doc = await tx.projectDocument.update({
      where: { id: documentId },
      data: {
        status: 'LOCKED',
        publishedAt: now,
        publishedById: publisherUserId,
        lockedAt: now,
        lockedById: publisherUserId
      }
    });

    return doc;
  });
}

// Step 12: Controlled Unlock upon Approved Edit Request
export async function approveEditRequest({ companyId, editRequestId, approverUserId }) {
  return await prisma.$transaction(async (tx) => {
    const editReq = await tx.editRequest.update({
      where: { id: editRequestId },
      data: {
        status: 'APPROVED',
        approvedById: approverUserId,
        approvedAt: new Date()
      }
    });

    // Temporarily unlock target section
    await tx.documentSection.update({
      where: { id: editReq.sectionId },
      data: {
        isLocked: false,
        lockedAt: null,
        status: 'DRAFT'
      }
    });

    return editReq;
  });
}
```
