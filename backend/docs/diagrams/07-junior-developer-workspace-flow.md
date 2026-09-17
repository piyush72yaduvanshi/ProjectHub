# 💻 DIA-07: Junior Developer Workspace & Conflict Escalation

> **Junior staging buffer, Senior review & merge pipeline, and Query/Conflict resolution flow.**

---

```mermaid
sequenceDiagram
    autonumber
    actor Jr as Junior Developer
    actor Sr as Senior Developer / TL
    participant API as Fastify API
    participant Staging as StagingItem Buffer
    participant Task as Task Engine (Prisma DB)
    participant Conflict as Conflict Management

    Note over Jr,Task: Execution Phase
    Sr->>API: 1. POST /api/v1/tasks/:id/assign (Assign Task to Junior)
    Jr->>API: 2. PATCH /api/v1/tasks/:id (status: IN_PROGRESS)

    Note over Jr,Staging: Staging Buffer Mechanism (Protection Layer)
    Jr->>Jr: Completes local code & unit tests
    Jr->>API: 3. POST /api/v1/tasks/:id/staging (Submit Code, PR Link, Notes)
    API->>Staging: Insert StagingItem (status: PENDING_REVIEW)
    API-->>Jr: Submission Buffered. Task marked "IN_REVIEW"

    Note over Sr,Staging: Senior Review Gate
    Sr->>API: 4. GET /api/v1/staging?taskId=:id (Inspect submitted work)
    alt Quality Issues or Incomplete Specs
        Sr->>API: 5a. PATCH /api/v1/staging/:id/reject (Feedback comments)
        API->>Staging: Update status: REJECTED
        API->>Task: Update task status: IN_PROGRESS
        API-->>Jr: Notification with revision feedback
    else Code Passes Standards
        Sr->>API: 5b. PATCH /api/v1/staging/:id/merge (Approved)
        API->>Staging: Update status: MERGED
        API->>Task: Update task status: COMPLETED
        API-->>Jr: Task marked COMPLETED. Code merged to main.
    end

    Note over Jr,Conflict: Query & Conflict Escalation
    opt Ambiguity or Blocked Dependencies
        Jr->>API: 6. POST /api/v1/tasks/:id/queries (Raise Query)
        API-->>Sr: Realtime Alert: "Junior blocked on Task #104"
        alt Query Unresolved & Progress Halted
            Sr->>API: 7. POST /api/v1/conflicts (Escalate to Formal Conflict)
            API->>Conflict: Log Conflict (severity: HIGH, status: OPEN)
            API-->>Task: Pause SLA Clock & Alert Dev Head
        end
    end
```
