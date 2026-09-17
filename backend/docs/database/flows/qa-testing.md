# 🚀 Flow Guide: Quality Assurance, Defect Resolution & QA Signoff

> Step-by-step walkthrough of QA test suite preparation, test run execution, automatic defect generation, verification cycles, and final project signoff.

---

## 📋 Flow Sequence

```mermaid
sequenceDiagram
    autonumber
    actor QA as QA / Tester
    actor Dev as Developer
    actor QAH as QA Head
    actor DH as Dev Head
    participant API as Fastify API
    participant DB as PostgreSQL

    QA->>API: 1. Create Test Cases mapped to Document Sections
    API->>DB: Insert TestCase (status: ACTIVE)
    QAH->>API: 2. Launch Test Run (environment: STAGING)
    API->>DB: Insert TestRun (status: RUNNING) & Initialize TestExecutions

    QA->>API: 3. Record TestExecution (result: FAIL) with MinIO screenshot
    Note over API,DB: Transaction
    API->>DB: Update TestExecution (result: FAIL)
    API->>DB: Insert TestEvidence (fileId from MinIO)
    API->>DB: Auto-create Defect (status: OPEN, severity: HIGH)
    Note over API,DB: Transaction Committed

    Dev->>API: 4. Fix Code & Mark Defect READY_FOR_RETEST
    API->>DB: Update Defect (status: READY_FOR_RETEST, fixedAt: now)
    QA->>API: 5. Retest & Verify Defect
    API->>DB: Update Defect (status: VERIFIED, verifiedAt: now)
    API->>DB: Update TestExecution (result: PASS)

    QAH->>API: 6. Request Project QA Signoff
    API->>DB: Verify 0 Open Defects & Insert QASignoff (status: PENDING)
    DH->>API: 7. Review & Approve QA Signoff
    API->>DB: Update QASignoff (status: APPROVED)
    API->>DB: Project Stage advances to CLIENT_POC / DELIVERED
```

---

## 💻 Backend Code Walkthrough

```javascript
// src/services/flows/qaFlow.service.js
import { prisma } from '../../config/prisma.js';

export async function completeQaCycleAndSignoff({ companyId, projectId, qaHeadUserId, devHeadUserId }) {
  return await prisma.$transaction(async (tx) => {
    // 1. Verify all Test Runs are completed
    const runningRuns = await tx.testRun.count({
      where: { projectId, status: 'RUNNING' }
    });
    if (runningRuns > 0) {
      throw new Error(`Cannot sign off: ${runningRuns} test runs are still in progress.`);
    }

    // 2. Verify no blocking open defects
    const blockingDefects = await tx.defect.count({
      where: {
        projectId,
        status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'REOPENED'] }
      }
    });
    if (blockingDefects > 0) {
      throw new Error(`Cannot sign off: ${blockingDefects} defects remain unresolved.`);
    }

    // 3. Create Approved QA Signoff
    const signoff = await tx.qASignoff.create({
      data: {
        companyId,
        projectId,
        requestedById: qaHeadUserId,
        reviewedById: devHeadUserId,
        status: 'APPROVED',
        signedAt: new Date(),
        comments: 'All regression suites passed with 0 blocking defects.'
      }
    });

    // 4. Advance Project Stage to CLIENT_POC
    await tx.project.update({
      where: { id: projectId },
      data: { stage: 'DELIVERED' }
    });

    return signoff;
  });
}
```
