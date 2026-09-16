# 🧪 Quality Assurance & Testing Architecture

> Technical guide to Test Cases, Test Runs, Executions, Evidence Uploads, Defect Management, and QA Signoffs in ProjectHub.

---

## 📋 Table of Contents

1. [Architecture & QA Workflow](#architecture--qa-workflow)
2. [Domain Models & Schema](#domain-models--schema)
   - [TestCase](#1-testcase-model)
   - [TestRun & TestExecution](#2-testrun--testexecution-models)
   - [TestEvidence](#3-testevidence-model)
   - [Defect & DefectComment](#4-defect--defectcomment-models)
   - [QASignoff](#5-qasignoff-model)
3. [QA Lifecycle State Machines](#qa-lifecycle-state-machines)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: Create Test Cases Linked to Document Section](#example-1-create-test-cases-linked-to-document-section)
   - [Example 2: Launch Test Run & Batch Initialize Executions](#example-2-launch-test-run--batch-initialize-executions)
   - [Example 3: Execute Test Case, Attach Evidence & Auto-Log Defect on FAIL](#example-3-execute-test-case-attach-evidence--auto-log-defect-on-fail)
   - [Example 4: Defect Lifecycle (Fix ➡️ Retest ➡️ Verify)](#example-4-defect-lifecycle-fix-️-retest-️-verify)
   - [Example 5: QA Signoff Approval Chain](#example-5-qa-signoff-approval-chain)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🏗️ Architecture & QA Workflow

The QA Engine in ProjectHub guarantees that software builds strictly conform to approved specifications:
- **Traceability**: Every `TestCase` can trace back directly to the originating `DocumentSection` (e.g. `API`, `FRONTEND`, `BUSINESS`).
- **Test Cycles (`TestRun`)**: Organized by environment (`STAGING`, `UAT`, `PRODUCTION`) and sprint.
- **Execution & Proof**: Every run produces an auditable `TestExecution` with screenshots or logs stored in `TestEvidence`.
- **Defect Tracking**: When an execution fails, a `Defect` is logged, assigned to an engineer, and verified through a retest loop.
- **Formal Signoff (`QASignoff`)**: The QA Head submits a final signoff report that Dev Head / Project Manager must approve before the project reaches `DELIVERED` or external `CLIENT_POC`.

```mermaid
flowchart TD
    Sec[DocumentSection] -->|Guides| TC[TestCase Catalog]
    TC -->|Included in| TR[TestRun: Sprint 1 UAT]
    TR -->|Generates| TE[TestExecution]
    TE -->|Pass| Pass[Mark Passed]
    TE -->|Fail| Def[Auto-Log Defect & Attach Evidence]
    Def -->|Dev Fixes| Retest[Ready for Retest]
    Retest -->|QA Verifies| Closed[Defect Closed]
    Pass --> Signoff[QA Head Signoff Request]
    Closed --> Signoff
    Signoff -->|Dev Head Approves| StageDone[Project Stage: QA Completed]
```

---

## 🏛️ Domain Models & Schema

### 1. TestCase Model

**Purpose:** Master test repository containing step-by-step procedures and expected outcomes.

```prisma
model TestCase {
  id             String           @id @default(uuid()) @db.Uuid
  companyId      String           @db.Uuid
  projectId      String           @db.Uuid
  sectionId      String?          @db.Uuid
  testCaseKey    String           // e.g. "TC-AUTH-001"
  title          String
  description    String?
  priority       TestCasePriority @default(MEDIUM)
  status         TestCaseStatus   @default(DRAFT)
  preconditions  Json?
  testSteps      Json             // [{ step: 1, action: "...", data: "...", expected: "..." }]
  expectedResult String?
  createdById    String           @db.Uuid
  createdAt      DateTime         @default(now())
  updatedAt      DateTime         @updatedAt
  deletedAt      DateTime?

  company        Company          @relation(fields: [companyId], references: [id])
  project        Project          @relation(fields: [projectId], references: [id], onDelete: Cascade)
  section        DocumentSection? @relation(fields: [sectionId], references: [id], onDelete: SetNull)
  createdBy      User             @relation("TestCaseCreator", fields: [createdById], references: [id])
  executions     TestExecution[]

  @@unique([projectId, testCaseKey])
  @@index([companyId])
  @@index([projectId])
  @@index([sectionId])
  @@map("test_cases")
}

enum TestCaseStatus {
  DRAFT
  ACTIVE
  DEPRECATED
}

enum TestCasePriority {
  LOW
  MEDIUM
  HIGH
  CRITICAL
}
```

---

### 2. TestRun & TestExecution Models

**Purpose:** Execution test cycle suite and individual test result logs.

```prisma
model TestRun {
  id          String          @id @default(uuid()) @db.Uuid
  companyId   String          @db.Uuid
  projectId   String          @db.Uuid
  name        String          // e.g. "Sprint 1 Regression Suite"
  description String?
  status      TestRunStatus   @default(PLANNED)
  environment String?         // "STAGING", "PRODUCTION", "LOCAL"
  createdById String          @db.Uuid
  startedAt   DateTime?
  completedAt DateTime?
  createdAt   DateTime        @default(now())
  updatedAt   DateTime        @updatedAt

  company     Company         @relation(fields: [companyId], references: [id])
  project     Project         @relation(fields: [projectId], references: [id], onDelete: Cascade)
  createdBy   User            @relation("TestRunCreator", fields: [createdById], references: [id])
  executions  TestExecution[]

  @@index([projectId, status])
  @@map("test_runs")
}

model TestExecution {
  id           String              @id @default(uuid()) @db.Uuid
  companyId    String              @db.Uuid
  testRunId    String              @db.Uuid
  testCaseId   String              @db.Uuid
  executedById String              @db.Uuid
  result       TestExecutionResult @default(NOT_RUN)
  actualResult String?
  notes        String?
  executedAt   DateTime?
  createdAt    DateTime            @default(now())

  company      Company             @relation(fields: [companyId], references: [id])
  testRun      TestRun             @relation(fields: [testRunId], references: [id], onDelete: Cascade)
  testCase     TestCase            @relation(fields: [testCaseId], references: [id], onDelete: Cascade)
  executedBy   User                @relation("TestExecutor", fields: [executedById], references: [id])
  defects      Defect[]
  testEvidence TestEvidence[]

  @@unique([testRunId, testCaseId])
  @@index([testRunId])
  @@index([result])
  @@map("test_executions")
}

enum TestRunStatus {
  PLANNED
  RUNNING
  COMPLETED
  CANCELLED
}

enum TestExecutionResult {
  NOT_RUN
  PASS
  FAIL
  BLOCKED
  SKIPPED
}
```

---

### 3. TestEvidence Model

**Purpose:** Image screenshots, video recordings, or network HAR logs confirming test behavior.

```prisma
model TestEvidence {
  id          String        @id @default(uuid()) @db.Uuid
  companyId   String        @db.Uuid
  executionId String        @db.Uuid
  fileId      String        @db.Uuid // Linked FileAsset in MinIO
  description String?
  createdAt   DateTime      @default(now())

  company     Company       @relation(fields: [companyId], references: [id], onDelete: Cascade)
  execution   TestExecution @relation(fields: [executionId], references: [id], onDelete: Cascade)
  file        FileAsset     @relation(fields: [fileId], references: [id], onDelete: Cascade)

  @@index([executionId])
  @@map("test_evidence")
}
```

---

### 4. Defect & DefectComment Models

**Purpose:** Comprehensive bug tracking with steps to reproduce, severity, and developer assignments.

```prisma
model Defect {
  id               String          @id @default(uuid()) @db.Uuid
  companyId        String          @db.Uuid
  projectId        String          @db.Uuid
  testExecutionId  String?         @db.Uuid
  title            String
  description      String
  severity         DefectSeverity  @default(MEDIUM)
  status           DefectStatus    @default(OPEN)
  reporterId       String          @db.Uuid
  assigneeId       String?         @db.Uuid
  environment      String?
  stepsToReproduce Json?
  expectedResult   String?
  actualResult     String?
  fixedAt          DateTime?
  verifiedAt       DateTime?
  createdAt        DateTime        @default(now())
  updatedAt        DateTime        @updatedAt

  company          Company         @relation(fields: [companyId], references: [id])
  project          Project         @relation(fields: [projectId], references: [id], onDelete: Cascade)
  testExecution    TestExecution?  @relation(fields: [testExecutionId], references: [id], onDelete: SetNull)
  reporter         User            @relation("DefectReporter", fields: [reporterId], references: [id])
  assignee         User?           @relation("DefectAssignee", fields: [assigneeId], references: [id], onDelete: SetNull)
  comments         DefectComment[]

  @@index([projectId, status])
  @@index([assigneeId, status])
  @@index([severity])
  @@map("defects")
}

model DefectComment {
  id        String   @id @default(uuid()) @db.Uuid
  companyId String   @db.Uuid
  defectId  String   @db.Uuid
  authorId  String   @db.Uuid
  message   String
  createdAt DateTime @default(now())

  company   Company  @relation(fields: [companyId], references: [id])
  defect    Defect   @relation(fields: [defectId], references: [id], onDelete: Cascade)
  author    User     @relation("DefectCommentAuthor", fields: [authorId], references: [id])

  @@index([defectId, createdAt])
  @@map("defect_comments")
}

enum DefectStatus {
  OPEN
  ASSIGNED
  IN_PROGRESS
  FIXED
  READY_FOR_RETEST
  VERIFIED
  REOPENED
  CLOSED
  WONT_FIX
}

enum DefectSeverity {
  LOW
  MEDIUM
  HIGH
  CRITICAL
}
```

---

### 5. QASignoff Model

**Purpose:** Formal quality gate signoff required before project release.

```prisma
model QASignoff {
  id            String          @id @default(uuid()) @db.Uuid
  companyId     String          @db.Uuid
  projectId     String          @db.Uuid
  requestedById String          @db.Uuid // QA Head
  reviewedById  String?         @db.Uuid // Dev Head / Manager
  status        QASignoffStatus @default(PENDING)
  comments      String?
  signedAt      DateTime?
  createdAt     DateTime        @default(now())

  company       Company         @relation(fields: [companyId], references: [id])
  project       Project         @relation(fields: [projectId], references: [id], onDelete: Cascade)
  requestedBy   User            @relation("QASignoffRequester", fields: [requestedById], references: [id])
  reviewedBy    User?           @relation("QASignoffReviewer", fields: [reviewedById], references: [id])

  @@index([projectId])
  @@index([status])
  @@map("qa_signoffs")
}

enum QASignoffStatus {
  PENDING
  APPROVED
  REJECTED
}
```

---

## 💻 Backend Implementation Examples

### Example 1: Create Test Cases Linked to Document Section

```javascript
// src/services/qa/testcase.service.js
import { prisma } from '../../config/prisma.js';

export async function createTestCase({
  companyId,
  projectId,
  sectionId,
  testCaseKey,
  title,
  priority = 'HIGH',
  testSteps,
  expectedResult,
  qaUserId
}) {
  return await prisma.testCase.create({
    data: {
      companyId,
      projectId,
      sectionId,
      testCaseKey,
      title,
      priority,
      status: 'ACTIVE',
      testSteps, // Array of step objects
      expectedResult,
      createdById: qaUserId
    }
  });
}
```

---

### Example 2: Launch Test Run & Batch Initialize Executions

```javascript
// src/services/qa/testRun.service.js
import { prisma } from '../../config/prisma.js';

export async function startTestRun({ companyId, projectId, name, environment, qaUserId }) {
  return await prisma.$transaction(async (tx) => {
    // 1. Fetch all active test cases for this project
    const testCases = await tx.testCase.findMany({
      where: { projectId, status: 'ACTIVE', deletedAt: null }
    });

    if (testCases.length === 0) {
      throw new Error('No active test cases found to run');
    }

    // 2. Create TestRun
    const testRun = await tx.testRun.create({
      data: {
        companyId,
        projectId,
        name,
        environment,
        status: 'RUNNING',
        startedAt: new Date(),
        createdById: qaUserId,
        executions: {
          create: testCases.map(tc => ({
            companyId,
            testCaseId: tc.id,
            executedById: qaUserId,
            result: 'NOT_RUN'
          }))
        }
      },
      include: { executions: true }
    });

    return testRun;
  });
}
```

---

### Example 3: Execute Test Case, Attach Evidence & Auto-Log Defect on FAIL

```javascript
// src/services/qa/execution.service.js
import { prisma } from '../../config/prisma.js';

export async function recordTestExecution({
  companyId,
  testRunId,
  testCaseId,
  qaUserId,
  result, // "PASS" | "FAIL" | "BLOCKED"
  actualResult,
  notes,
  evidenceFileId,
  defectAssigneeId
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Update TestExecution
    const execution = await tx.testExecution.update({
      where: {
        testRunId_testCaseId: { testRunId, testCaseId }
      },
      data: {
        executedById: qaUserId,
        result,
        actualResult,
        notes,
        executedAt: new Date()
      },
      include: { testCase: true }
    });

    // 2. Attach Evidence File if provided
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

    // 3. Auto-raise Defect if result is FAIL
    let defect = null;
    if (result === 'FAIL') {
      defect = await tx.defect.create({
        data: {
          companyId,
          projectId: execution.testCase.projectId,
          testExecutionId: execution.id,
          title: `Failure in ${execution.testCase.testCaseKey}: ${execution.testCase.title}`,
          description: notes || 'Test case execution failed.',
          severity: execution.testCase.priority === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
          status: 'OPEN',
          reporterId: qaUserId,
          assigneeId: defectAssigneeId || null,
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

### Example 4: Defect Lifecycle (Fix ➡️ Retest ➡️ Verify)

```javascript
// src/services/qa/defectWorkflow.service.js
import { prisma } from '../../config/prisma.js';

// Developer fixes defect
export async function markDefectFixed({ defectId, devUserId }) {
  return await prisma.defect.update({
    where: { id: defectId },
    data: {
      status: 'READY_FOR_RETEST',
      fixedAt: new Date()
    }
  });
}

// QA verifies fix
export async function verifyDefect({ defectId, qaUserId, verified }) {
  return await prisma.defect.update({
    where: { id: defectId },
    data: {
      status: verified ? 'VERIFIED' : 'REOPENED',
      verifiedAt: verified ? new Date() : null
    }
  });
}
```

---

### Example 5: QA Signoff Approval Chain

```javascript
// src/services/qa/signoff.service.js
import { prisma } from '../../config/prisma.js';

// QA Head requests release signoff
export async function requestQASignoff({ companyId, projectId, qaHeadUserId, comments }) {
  return await prisma.$transaction(async (tx) => {
    // Check if open unresolved defects exist
    const openDefects = await tx.defect.count({
      where: {
        projectId,
        status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'REOPENED'] }
      }
    });

    if (openDefects > 0) {
      throw new Error(`Cannot request signoff. ${openDefects} unresolved defects remain.`);
    }

    const signoff = await tx.qASignoff.create({
      data: {
        companyId,
        projectId,
        requestedById: qaHeadUserId,
        comments,
        status: 'PENDING'
      }
    });

    return signoff;
  });
}

// Dev Head approves QA signoff
export async function approveQASignoff({ signoffId, approverUserId, comments }) {
  return await prisma.qASignoff.update({
    where: { id: signoffId },
    data: {
      status: 'APPROVED',
      reviewedById: approverUserId,
      signedAt: new Date(),
      comments
    }
  });
}
```

---

## 📡 Frontend Integration Contract

### GET `/api/v1/projects/:projectId/qa/summary`
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "totalTestCases": 45,
    "activeRun": {
      "id": "run-001",
      "name": "Sprint 2 Regression Suite",
      "status": "RUNNING",
      "passCount": 38,
      "failCount": 4,
      "pendingCount": 3
    },
    "openDefects": 4,
    "signoffStatus": "PENDING"
  }
}
```
