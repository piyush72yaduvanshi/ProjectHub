# 🧪 Phase 10: QA Testing & API Toolkit Developer Guide

> **Test Suites, Test Runs, Evidence Uploads, Defect Resolution Lifecycle, QA Signoff, and Postman v2.1 Sync.**

---

## 1. Objectives & Scope

Phase 10 implements the verification and API development toolkit:
- Traceable test cases: Every `TestCase` links directly to a `DocumentSection`.
- Test cycles: Executing test runs across environments (`STAGING`, `PROD`).
- Evidence uploads: Attaching screenshots and network logs via `TestEvidence` stored in MinIO.
- Defect resolution lifecycle: Bug reporting, developer fix, and re-test verification.
- QA Signoff: Gatekeeper certification required before project delivery.
- Technical API Toolkit: API catalog, live latency probes (`ApiTestRun`), and one-click Postman v2.1 export.

---

## 2. QA & API Verification Flow

```mermaid
flowchart LR
    Sec[Specification Section] --> TC[TestCase Created]
    TC --> TR[TestRun Initiated]
    TR --> TE[Execute Test]
    TE -- FAIL --> Def[Auto-Log Defect + MinIO Screenshot]
    Def --> Fix[Developer Fixes Code]
    Fix --> Retest[QA Verifies & Retests]
    Retest --> Passed[Test Marked PASS]
    
    Passed --> SignoffCheck{Zero Blocking Defects?}
    SignoffCheck -- Yes --> QASignoff[QA Head Signoff Approved]
    
    APICol[API Collection] --> Endp[Endpoints & JSON Schemas]
    Endp --> Probe[Live HTTP Test Run]
    Endp --> Postman[Export Postman v2.1 Collection]
```

---

## 3. Test Execution & Auto-Defect Service

```javascript
// src/services/qa/qaExecution.service.js
import { prisma } from '../../config/prisma.js';

export async function executeTestCaseWithEvidence({
  companyId,
  testRunId,
  testCaseId,
  qaUserId,
  result, // "PASS" | "FAIL" | "BLOCKED"
  actualResult,
  notes,
  evidenceFileId
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Update TestExecution
    const execution = await tx.testExecution.update({
      where: { testRunId_testCaseId: { testRunId, testCaseId } },
      data: {
        executedById: qaUserId,
        result,
        actualResult,
        notes,
        executedAt: new Date()
      },
      include: { testCase: true }
    });

    // 2. Attach Evidence in MinIO
    if (evidenceFileId) {
      await tx.testEvidence.create({
        data: {
          companyId,
          executionId: execution.id,
          fileId: evidenceFileId,
          description: `Execution evidence for ${execution.testCase.testCaseKey}`
        }
      });
    }

    // 3. Auto-raise Defect if failed
    let defect = null;
    if (result === 'FAIL') {
      defect = await tx.defect.create({
        data: {
          companyId,
          projectId: execution.testCase.projectId,
          testExecutionId: execution.id,
          title: `Bug in ${execution.testCase.testCaseKey}: ${execution.testCase.title}`,
          description: notes || 'Automated failure during test execution.',
          severity: execution.testCase.priority === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
          status: 'OPEN',
          reporterId: qaUserId,
          stepsToReproduce: execution.testCase.testSteps,
          expectedResult: execution.testCase.expectedResult,
          actualResult
        }
      });
    }

    return { execution, defect };
  });
}
```

---

## 4. Postman Collection v2.1 Synchronization

```javascript
// src/services/api/postmanSync.service.js
import { prisma } from '../../config/prisma.js';

export async function exportProjectPostmanSuite(projectId, companyId) {
  const project = await prisma.project.findFirstOrThrow({
    where: { id: projectId, companyId },
    include: {
      apiCollections: {
        include: {
          endpoints: { include: { parameters: true } }
        }
      }
    }
  });

  return {
    info: {
      name: `${project.name} API Collection`,
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
    },
    item: project.apiCollections.flatMap(col => ({
      name: col.name,
      item: col.endpoints.map(ep => ({
        name: ep.name,
        request: {
          method: ep.method,
          url: {
            raw: `{{baseUrl}}${ep.path}`,
            host: ['{{baseUrl}}'],
            path: ep.path.split('/').filter(Boolean),
            query: ep.parameters
              .filter(p => p.location === 'QUERY')
              .map(p => ({ key: p.name, value: p.defaultValue || '' }))
          },
          header: ep.parameters
            .filter(p => p.location === 'HEADER')
            .map(p => ({ key: p.name, value: p.defaultValue || '', type: 'text' })),
          body: ep.requestSchema ? {
            mode: 'raw',
            raw: JSON.stringify(ep.requestSchema, null, 2),
            options: { raw: { language: 'json' } }
          } : undefined
        }
      }))
    })),
    variable: [{ key: 'baseUrl', value: 'https://api-staging.example.com' }]
  };
}
```
