# 🌐 DIA-09: Customer POC Data Quarantine & Security Architecture

> **Security isolation boundary separating internal development data from public customer-facing milestones.**

---

```mermaid
flowchart LR
    subgraph InternalBoundary["🔒 Internal Secure Boundary (Authenticated & RBAC Enforced)"]
        Chat["Internal ProjectChat & Messages"]
        Queries["Junior Queries & Blockers"]
        Conflicts["Team Escalations & Conflict Records"]
        CodeRepos["Git Commits, Code & StagingItems"]
        Creds["Database Credentials & API Secrets"]
        Defects["Internal QA Defects & Failures"]
        DocDrafts["Unapproved Spec Drafts"]
    end

    subgraph SanitizationEngine["🛡️ Data Sanitization & Quarantine Engine"]
        Filter["Strict Projection Filter<br/>(Hard-coded Prisma select: { stage, progress, milestoneName, completedAt })"]
        MgrApproval{"Manager Approval Gate<br/>(Explicit Signoff required for each 3/7-day snapshot)"}
        Hasher["SHA-256 Public Token Hasher<br/>Raw Token NEVER stored in DB"]
    end

    subgraph PublicBoundary["🌍 Public Customer-Facing Portal (Read-Only)"]
        PublicClient["Client Browser (No Internal Login Required)"]
        PublicSnapshot["Sanitized Milestone Progress Card<br/>- Overall Completion %<br/>- Current Verified Phase<br/>- Published PDF Deliverable"]
    end

    %% Internal Data to Quarantine Engine
    Chat x-- Hard Blocked --x Filter
    Queries x-- Hard Blocked --x Filter
    Conflicts x-- Hard Blocked --x Filter
    CodeRepos x-- Hard Blocked --x Filter
    Creds x-- Hard Blocked --x Filter
    Defects x-- Hard Blocked --x Filter

    DocDrafts -->|Only When Approved| MgrApproval
    MgrApproval -->|Approved Snapshot| Filter

    %% Sanitization to Public
    Filter --> Hasher
    Hasher --> PublicSnapshot
    PublicClient -->|GET /api/v1/poc/:rawToken| Hasher
    PublicSnapshot -.-> PublicClient
```
