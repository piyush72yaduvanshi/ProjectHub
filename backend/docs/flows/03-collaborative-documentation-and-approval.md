# 🌊 FLOW-03: Collaborative Documentation, AI Assistance & Locking

> **Steps 4, 5, 8 & 9: Scoped multi-author sections, AI assistant, auto-compilation, verification, and locking.**

---

```mermaid
sequenceDiagram
    autonumber
    actor DH as Dev Head
    actor Dev as Section Author (FE / BE Lead)
    participant AI as AI Documentation Assistant
    participant API as Fastify API
    participant DB as PostgreSQL

    Note over DH,DB: Step 4: Section Scoping
    DH->>API: POST /api/v1/documents/:id/sections (Create Section: "Auth & RBAC", assignedTo: "user_be_lead")
    API->>DB: Insert DocumentSection (status: DRAFT, isLocked: false)

    Note over Dev,AI: Parallel Drafting with AI Assistant
    Dev->>API: POST /api/v1/ai/prompt (prompt: "Generate JWT rotation schema for Fastify")
    API->>AI: Call OpenAI / Gemini with Token Quota Check
    AI-->>API: Return generated markdown specification
    API-->>Dev: Return formatted markdown draft

    Dev->>API: PUT /api/v1/sections/:id (content: "# Auth Spec...", status: PENDING_REVIEW)
    API->>DB: Insert SectionSubmission & Update DocumentSection

    Note over DH,DB: Section Approval
    DH->>API: PATCH /api/v1/sections/:id/review (status: APPROVED)
    API->>DB: Update DocumentSection status: APPROVED

    Note over API,DB: Step 5: System Auto-Compilation
    API->>DB: Check if ALL required sections are APPROVED
    API->>DB: Compile sections into unified ProjectDocument (Version 1.0)
    API->>DB: Update Project stage: AUTO_COMPILATION ➡️ DESIGN_HANDOFF

    Note over DH,DB: Step 8 & 9: Verification & Permanent Lock
    DH->>API: POST /api/v1/documents/:id/verify (Comprehensive cross-team audit)
    API->>DB: Update verificationStatus: VERIFIED
    
    DH->>API: POST /api/v1/documents/:id/publish-and-lock
    API->>DB: Compute SHA-256 Checksum of unified markdown<br/>Update DocumentVersion (isLocked: true, status: PUBLISHED)<br/>Advance Project stage: VERIFICATION ➡️ PUBLISHED_LOCKED ➡️ EXECUTION
```
