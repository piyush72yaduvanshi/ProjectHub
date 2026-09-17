# 📝 DIA-06: Collaborative Documentation & Locking Engine

> **Multi-author section assignment, AI prompt governance, auto-compilation, locking, and formal edit request workflow.**

---

```mermaid
flowchart TD
    subgraph Authoring["1. Section Scoping & Parallel Authoring"]
        DH["Dev Head / Architect"] -->|Scoping & Assigning| S1["Section: Frontend Specs (Assigned to FE Lead)"]
        DH -->|Scoping & Assigning| S2["Section: Backend APIs (Assigned to BE Lead)"]
        DH -->|Scoping & Assigning| S3["Section: QA Test Strategy (Assigned to QA Lead)"]

        S1 -->|Drafting| S1_Draft["FE Draft with Markdown + UI Wireframes"]
        S2 -->|AI Enhancement| AI_Prompt["AI Assistant: Generate OpenAPI 3.0 Schema"]
        AI_Prompt --> S2_Draft["BE Draft with Data Dictionary & Endpoints"]
        S3 -->|Drafting| S3_Draft["QA Draft with Acceptance Criteria"]
    end

    subgraph ReviewGate["2. Review & Signoff Gate"]
        S1_Draft -->|Submit| Rev1{"Dev Head Review"}
        S2_Draft -->|Submit| Rev2{"Dev Head Review"}
        S3_Draft -->|Submit| Rev3{"Dev Head Review"}

        Rev1 -->|Changes Needed| S1_Draft
        Rev2 -->|Changes Needed| S2_Draft
        Rev3 -->|Changes Needed| S3_Draft

        Rev1 -->|Approved| Comp["Auto-Compilation Engine"]
        Rev2 -->|Approved| Comp
        Rev3 -->|Approved| Comp
    end

    subgraph CompileAndLock["3. Compilation & Lock Gate"]
        Comp --> UnifiedDoc["Unified Master ProjectDocument (Version 1.0)"]
        UnifiedDoc --> LockAction["Verification Passed -> Lock Engine"]
        LockAction --> LockedDoc["Status = PUBLISHED, isLocked = TRUE<br/>SHA-256 Checksum Computed"]
    end

    subgraph EditReq["4. Post-Publish Change Management"]
        LockedDoc -->|Direct Mutation Attempt| Blocked["❌ 423 Locked: Mutations Prohibited"]
        LockedDoc -->|Formal Change Request| ER["Submit EditRequest<br/>(Reason, Proposed Changes, Impact)"]
        ER --> ER_Review{"Dev Head Approval"}
        ER_Review -->|Rejected| LockedDoc
        ER_Review -->|Approved| UnlockSection["Section Unlocked for Modification (status: REVISION)"]
        UnlockSection --> ReAuthor["Author Applies Edits"]
        ReAuthor --> ReCompile["Re-Compile -> New Version 1.1 -> Re-Lock"]
    end
```
