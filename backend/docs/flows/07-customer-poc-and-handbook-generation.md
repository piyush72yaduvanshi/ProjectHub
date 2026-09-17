# 🌊 FLOW-07: Customer POC Portal & Handbook PDF Generation

> **Step 12: Customer POC generation, public SHA-256 access, scheduled auto-refresh approval, and PDF handbook compilation.**

---

```mermaid
flowchart TD
    Start(["Project Reaches DELIVERED Stage"]) --> Branch{"Action Triggered"}

    %% BRANCH A: HANDBOOK COMPILATION
    Branch -->|Compile Deliverable| InitHB["POST /api/v1/handbooks (projectId, title: 'Client Project Handbook v1.0')"]
    InitHB --> WorkerHB["BullMQ Worker: Fetch Published Specs + Approved Designs + API Docs"]
    WorkerHB --> RenderPDF["Puppeteer / PDFKit Engine: Render Formatted PDF Deliverable"]
    RenderPDF --> UploadS3["Upload PDF to MinIO Object Storage (Bucket: company-public)"]
    UploadS3 --> SaveHB["Insert HandbookExport Record with downloadUrl"]
    SaveHB --> HBDone(["Handbook Ready for Client Download"])

    %% BRANCH B: CUSTOMER POC PORTAL
    Branch -->|Enable Customer View| GenPOC["Manager triggers: POST /api/v1/poc/generate"]
    GenPOC --> CreateToken["Generate 64-char crypto random token<br/>Compute SHA-256 Hash<br/>Store hash in ProjectPoc.publicTokenHash"]
    CreateToken --> ReturnLink["Return Shareable Public Link:<br/>https://app.projecthub.io/poc/raw_token_xyz"]

    ReturnLink --> ClientVisits["External Client opens link in browser"]
    ClientVisits --> ValidateHash["Fastify API receives rawToken -> Hashes it -> Queries DB by hash"]
    ValidateHash --> LogAudit["Log PocAccessLog (Client IP, User-Agent, Timestamp)"]
    LogAudit --> RenderSanitized["Render Clean Milestone Card:<br/>- Project Name & Code<br/>- Verified Stage (DELIVERED)<br/>- 100% Progress Bar<br/>- Download Handbook Link<br/>(ZERO internal chats, queries, or credentials)"]

    %% AUTO-REFRESH CYCLE
    RenderSanitized --> Wait7Days["Day 7: Auto-Refresh Cron triggers"]
    Wait7Days --> GenSnapshot["System creates PocVersion (status: PENDING_APPROVAL)"]
    GenSnapshot --> AlertMgr["Email Manager: 'Review and approve milestone refresh for Client'"]
    AlertMgr --> MgrDecision{"Manager Approves Snapshot?"}
    MgrDecision -->|No| KeepOld["Keep previous snapshot visible"]
    MgrDecision -->|Yes| PublishSnapshot["Update PocVersion (isPublished: true)<br/>Client sees latest verified progress on next refresh"]
```
