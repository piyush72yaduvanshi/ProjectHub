# 🌊 FLOW-06: QA Testing, Defect Resolution & Signoff Gate

> **Step 11: Test run generation, execution, MinIO evidence attachment, defect triage, and QA signoff.**

---

```mermaid
sequenceDiagram
    autonumber
    actor QA as QA Engineer
    actor Dev as Developer
    actor QALead as QA Lead
    participant API as Fastify API
    participant MinIO as MinIO S3 Storage
    participant DB as PostgreSQL

    Note over QALead,DB: 1. Test Run Initialization
    QALead->>API: POST /api/v1/qa/test-runs (projectId, name: "Release Candidate 1.0 Suite")
    API->>DB: Insert TestRun (status: IN_PROGRESS)

    Note over QA,MinIO: 2. Test Execution & Evidence Capture
    QA->>API: POST /api/v1/qa/test-runs/:id/executions (testCaseId, status: FAILED)
    API->>DB: Insert TestExecution (status: FAILED)

    QA->>API: POST /api/v1/files/upload-url (fileName: "crash_log.png", mimeType: "image/png")
    API-->>QA: Return Pre-Signed S3 Upload URL
    QA->>MinIO: Direct HTTP PUT Image Evidence
    QA->>API: POST /api/v1/qa/executions/:id/evidence (fileAssetId, caption: "Null pointer error")
    API->>DB: Insert TestEvidence

    Note over QA,Dev: 3. Defect Lifecycle
    QA->>API: POST /api/v1/qa/defects (executionId, title: "Auth token crashes on null scope", severity: CRITICAL)
    API->>DB: Insert Defect (status: OPEN)
    API-->>Dev: Alert: "CRITICAL Defect assigned to you"

    Dev->>Dev: Fixes issue & pushes commit
    Dev->>API: PATCH /api/v1/qa/defects/:id (status: RESOLVED, fixNotes: "Handled null check")
    API->>DB: Update Defect status: RESOLVED

    QA->>API: PATCH /api/v1/qa/defects/:id/verify (status: CLOSED)
    API->>DB: Update Defect status: CLOSED

    Note over QALead,DB: 4. Mandatory Signoff Gate
    QALead->>API: POST /api/v1/qa/signoff (projectId, signoffNotes: "All critical tests pass")
    API->>DB: Query for any OPEN Critical or High Defects
    alt Unresolved Defects Found
        API-->>QALead: 422 Unprocessable: "Cannot sign off. 2 Critical defects still OPEN."
    else All Passed & Closed
        API->>DB: Insert QASignoff (signedBy: "user_qa_lead", status: APPROVED)
        API->>DB: Advance Project Stage: QA ➡️ DELIVERED
        API-->>QALead: 200 OK: Stage advanced to DELIVERED
    end
```
