# 🚀 Flow Guide: Collaborative Documentation, Compilation & Locking

> Step-by-step walkthrough of multi-author section authoring (Step 4), automatic section merging (Step 5), document publish & lock (Step 9), and post-publish changes (Step 12).

---

## 📋 Flow Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Backend / Frontend Dev
    actor TL as Team Lead
    actor DH as Dev Head
    participant API as Fastify API
    participant DB as PostgreSQL

    Dev->>API: 1. Author Section Content & Version (Draft)
    API->>DB: Insert DocumentSectionVersion
    Dev->>API: 2. Submit Section for Review
    API->>DB: Insert SectionSubmission (status: SUBMITTED)
    API->>DB: Update DocumentSection (status: IN_REVIEW)

    TL->>API: 3. Review & Approve Section
    API->>DB: Insert SectionReview (decision: APPROVED)
    API->>DB: Update DocumentSection (status: APPROVED)

    Note over API,DB: Once All Required Sections are APPROVED
    TL->>API: 4. POST /api/v1/documents/:id/compile (Step 5 Auto-Merge)
    API->>DB: Auto-merge sections in sortOrder into DocumentVersion.compiledContent
    API->>DB: Update ProjectDocument (status: VERIFIED)

    DH->>API: 5. POST /api/v1/documents/:id/publish (Step 9 Publish & Lock)
    API->>DB: Lock all DocumentSection (isLocked: true, status: LOCKED)
    API->>DB: Update DocumentVersion (status: PUBLISHED)
    API->>DB: Update ProjectDocument (status: LOCKED)

    Note over Dev,API: Post-Publish Modification (Step 12)
    Dev->>API: 6. Request Change (POST /api/v1/documents/edit-request)
    API->>DB: Insert EditRequest (status: PENDING)
    DH->>API: 7. Approve EditRequest
    API->>DB: Update DocumentSection (isLocked: false, status: DRAFT)
```

---

## 💻 Backend Code Walkthrough

```javascript
// src/services/flows/documentFlow.service.js
import { prisma } from '../../config/prisma.js';

export async function executeDocumentCompilationAndLockFlow({ companyId, documentId, devHeadUserId }) {
  return await prisma.$transaction(async (tx) => {
    // 1. Fetch document and all sections
    const doc = await tx.projectDocument.findUniqueOrThrow({
      where: { id: documentId },
      include: {
        sections: {
          orderBy: { sortOrder: 'asc' },
          include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } }
        }
      }
    });

    // 2. Ensure all sections are APPROVED
    const pendingSections = doc.sections.filter(s => s.status !== 'APPROVED');
    if (pendingSections.length > 0) {
      throw new Error(`Cannot compile document. ${pendingSections.length} sections are not yet approved.`);
    }

    // 3. Step 5: Auto-Compilation
    const compiledContent = {
      title: doc.title,
      compiledAt: new Date(),
      sections: doc.sections.map(s => ({
        key: s.sectionKey,
        title: s.title,
        sortOrder: s.sortOrder,
        content: s.versions[0]?.content || null
      }))
    };

    const nextVersionNumber = doc.currentVersionNumber + 1;

    const compiledVersion = await tx.documentVersion.create({
      data: {
        companyId,
        documentId: doc.id,
        versionNumber: nextVersionNumber,
        status: 'PUBLISHED',
        compiledContent,
        createdById: devHeadUserId,
        verifiedById: devHeadUserId,
        verifiedAt: new Date(),
        publishedAt: new Date()
      }
    });

    // 4. Step 9: Lock all sections and update Document status
    await tx.documentSection.updateMany({
      where: { documentId: doc.id },
      data: {
        isLocked: true,
        lockedAt: new Date(),
        status: 'LOCKED'
      }
    });

    const publishedDoc = await tx.projectDocument.update({
      where: { id: doc.id },
      data: {
        status: 'LOCKED',
        currentVersionNumber: nextVersionNumber,
        publishedVersionId: compiledVersion.id,
        publishedById: devHeadUserId,
        publishedAt: new Date(),
        lockedById: devHeadUserId,
        lockedAt: new Date()
      }
    });

    return { publishedDoc, compiledVersion };
  });
}
```
