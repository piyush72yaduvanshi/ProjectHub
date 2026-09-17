# 🎨 Phase 8: Design Handoff & Assets Developer Guide

> **Step 6: Design Handoff, Screen-Level Assignments, MinIO Asset Uploads, Figma Prototype Links, and Step 7: Design Completion & Merge.**

---

## 1. Objectives & Scope

Phase 8 implements the UI/UX design workflow:
- Step 6 Handoff: Design Head receives the approved `FRONTEND` and `UI_UX` specification sections.
- Screen assignment: Design Head breaks down screens and assigns individual screen deliverables (`DesignAssignment`) to designers.
- Asset storage: Direct-to-MinIO pre-signed image/wireframe uploads (`DesignAsset`).
- Prototype tracking: External Figma or Adobe XD URLs recorded per `DesignVersion`.
- Step 7 Completion: Design Head reviews mockups, resolves feedback (`DesignFeedback`), and merges design deliverables into the project baseline.

---

## 2. Design Handoff & Completion Flow

```mermaid
flowchart LR
    Doc[Approved UI_UX Spec] -->|Step 6 Handoff| DH[Design Head]
    DH -->|Splits Screens| DA[DesignAssignment]
    DA -->|Assigned To| Des[UI/UX Designer]
    Des -->|Uploads Mockups| S3[MinIO S3 Assets]
    Des -->|Links Prototype| DV[DesignVersion: Figma Link]
    DH -->|Reviews & Comments| FB[DesignFeedback]
    FB -->|Resolved| DHAppr[Step 7: Design Head Approval]
    DHAppr -->|All Screens Completed| Verif[Project Ready for Verification]
```

---

## 3. Screen Assignment & MinIO Asset Upload Service

```javascript
// src/services/design/designWorkflow.service.js
import { prisma } from '../../config/prisma.js';

// Step 6: Design Head assigns screen
export async function assignScreenToDesigner({
  companyId,
  projectId,
  sectionId,
  designHeadUserId,
  designerUserId,
  screenName,
  screenKey,
  dueDays = 5
}) {
  return await prisma.designAssignment.create({
    data: {
      companyId,
      projectId,
      sectionId,
      designerId: designerUserId,
      assignedById: designHeadUserId,
      screenName,
      screenKey,
      status: 'ASSIGNED',
      dueDate: new Date(Date.now() + dueDays * 86400000)
    }
  });
}

// Designer uploads screen version with MinIO asset & Figma link
export async function submitScreenDesignVersion({
  companyId,
  projectId,
  assignmentId,
  designerUserId,
  prototypeUrl,
  notes,
  assetData // { name, fileName, mimeType, sizeBytes, storageKey }
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Get or create Master Design entity
    const assignment = await tx.designAssignment.findUniqueOrThrow({
      where: { id: assignmentId }
    });

    let design = await tx.design.findFirst({
      where: { projectId, sectionId: assignment.sectionId }
    });

    if (!design) {
      design = await tx.design.create({
        data: {
          companyId,
          projectId,
          sectionId: assignment.sectionId,
          name: `${assignment.screenName} Design Suite`,
          createdById: designerUserId,
          status: 'IN_REVIEW'
        }
      });
    }

    // 2. Create DesignAsset (MinIO reference)
    const asset = await tx.designAsset.create({
      data: {
        companyId,
        projectId,
        assignmentId,
        uploadedById: designerUserId,
        name: assetData.name,
        fileName: assetData.fileName,
        mimeType: assetData.mimeType,
        fileSize: BigInt(assetData.sizeBytes),
        storageKey: assetData.storageKey
      }
    });

    // 3. Create DesignVersion
    const versionCount = await tx.designVersion.count({ where: { designId: design.id } });
    const version = await tx.designVersion.create({
      data: {
        companyId,
        designId: design.id,
        assignmentId,
        versionNumber: versionCount + 1,
        prototypeUrl,
        notes,
        status: 'IN_REVIEW',
        createdById: designerUserId
      }
    });

    // 4. Update assignment status
    await tx.designAssignment.update({
      where: { id: assignmentId },
      data: { status: 'SUBMITTED' }
    });

    return { version, asset };
  });
}
```

---

## 4. Step 7: Design Completion & Merge Service

```javascript
// src/services/design/completion.service.js
import { prisma } from '../../config/prisma.js';

export async function approveScreenDesign({ assignmentId, designHeadUserId }) {
  return await prisma.$transaction(async (tx) => {
    // 1. Mark assignment approved
    const assignment = await tx.designAssignment.update({
      where: { id: assignmentId },
      data: {
        status: 'APPROVED',
        completedAt: new Date()
      }
    });

    // 2. Check if all project screen assignments are completed
    const pendingCount = await tx.designAssignment.count({
      where: {
        projectId: assignment.projectId,
        status: { not: 'APPROVED' }
      }
    });

    if (pendingCount === 0) {
      // Mark master designs approved
      await tx.design.updateMany({
        where: { projectId: assignment.projectId },
        data: { status: 'APPROVED' }
      });
    }

    return { assignment, allDesignsCompleted: pendingCount === 0 };
  });
}
```
