# 🧪 DIA-08: QA Testing & Zero-Defect Signoff Gate

> **Test execution pipeline, MinIO evidence capture, Defect triage lifecycle, and mandatory Signoff Gate.**

---

```mermaid
flowchart TD
    Start(["Feature Code Merged"]) --> CreateRun["QA Lead creates TestRun<br/>(Scope: Regression, Smoke, Full Suite)"]

    CreateRun --> ExecTests["QA Engineer runs TestCases"]

    ExecTests --> Result{"Test Result?"}

    Result -->|PASSED| LogPass["Update TestExecution: PASSED"]
    Result -->|FAILED| UploadEvidence["Upload Screenshot / Video to MinIO Object Storage"]

    UploadEvidence --> CreateDefect["Log Defect in DB<br/>(Attach MinIO fileAssetId, Severity: CRITICAL/HIGH)"]

    CreateDefect --> DevFix["Assign Defect to Developer -> Developer Fixes & Re-submits"]

    DevFix --> Retest{"QA Re-tests Defect"}
    Retest -->|Still Broken| CreateDefect
    Retest -->|Verified Fixed| CloseDefect["Defect Status: CLOSED"]

    LogPass --> CheckAll{"Are all TestCases in Run executed?"}
    CloseDefect --> CheckAll

    CheckAll -->|No| ExecTests
    CheckAll -->|Yes| SignoffAudit{"Zero-Defect Signoff Audit<br/>Are there any OPEN Critical or High Defects?"}

    SignoffAudit -->|Yes - Defects Exist| BlockSignoff["❌ 422 Unprocessable Entity<br/>Signoff Blocked until all Critical/High Defects are CLOSED"]
    BlockSignoff --> DevFix

    SignoffAudit -->|Zero Defects| GenSignoff["✅ Generate QASignoff Record<br/>QA Head digital signature attached"]

    GenSignoff --> AdvanceStage["Advance Project Stage: QA -> DELIVERED"]
```
