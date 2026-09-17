# 🌊 FLOW-05: Task Execution & Junior Staging Buffer Workflow

> **Step 10: Task breakdown, Junior developer commits to StagingItem buffer, Senior review and merge.**

---

```mermaid
sequenceDiagram
    autonumber
    actor TL as Tech Lead / Senior Dev
    actor Jr as Junior Developer
    participant API as Fastify API
    participant Buffer as StagingItem Buffer
    participant Tasks as Task Engine (Prisma DB)
    participant QA as QA Test Engine

    Note over TL,Tasks: 1. Task Generation & Assignment
    TL->>API: POST /api/v1/tasks (projectId, title: "Build JWT Rotation", assignedTo: "jr_dev_01", estHours: 12)
    API->>Tasks: Insert Task (status: TODO)
    API-->>Jr: Realtime Notification: "Task #204 assigned to you"

    Note over Jr,Buffer: 2. Junior Coding & Staging Submission
    Jr->>API: PATCH /api/v1/tasks/:id (status: IN_PROGRESS)
    Jr->>Jr: Develops locally & passes unit tests
    Jr->>API: POST /api/v1/tasks/:id/staging (prUrl, branchName, notes, diffSummary)
    API->>Buffer: Insert StagingItem (status: PENDING_REVIEW)
    API->>Tasks: Update Task status: IN_REVIEW
    API-->>TL: Alert: "Junior submission ready for review on Task #204"

    Note over TL,Buffer: 3. Senior Verification & Merge Gate
    TL->>API: GET /api/v1/staging/:id (Inspect PR, verify test coverage)
    alt Review Fails (Bugs / Incomplete code)
        TL->>API: PATCH /api/v1/staging/:id/reject (reviewNotes: "Missing token expiry test")
        API->>Buffer: Update StagingItem status: REJECTED
        API->>Tasks: Update Task status: IN_PROGRESS
        API-->>Jr: Notification with rejection feedback
    else Review Passes
        TL->>API: PATCH /api/v1/staging/:id/merge (Approved)
        API->>Buffer: Update StagingItem status: MERGED
        API->>Tasks: Update Task status: COMPLETED
        API->>QA: Notify QA Lead: Feature ready for test suite inclusion
    end
```
