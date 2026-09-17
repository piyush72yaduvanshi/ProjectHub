# 🗄️ DIA-03: Master Database Domain Architecture & ERD

> **Core domain model relationships across Tenancy, Billing, Org, Projects, Docs, Tasks, QA, and POC.**

---

```mermaid
erDiagram
    %% PLATFORM & TENANCY
    Company ||--o{ User : employs
    Company ||--o{ Subscription : maintains
    Company ||--o{ Project : owns
    Company ||--o{ Department : organizes
    PlatformAdmin ||--o{ Company : manages

    %% SUBSCRIPTION & BILLING
    Plan ||--o{ Subscription : tiers
    Plan ||--o{ PlanLimit : enforces
    Subscription ||--o{ Invoice : bills
    Invoice ||--o{ Payment : clears
    Company ||--o{ UsageCounter : tracks

    %% ORGANIZATION & RBAC
    User ||--o{ Role : assigns
    Role ||--o{ Permission : grants
    Department ||--o{ Team : contains
    Team ||--o{ TeamMember : includes
    User ||--o{ TeamMember : joins
    User ||--o{ User : reports_to_manager

    %% CRM & LEADS
    Company ||--o{ Client : registers
    Client ||--o{ Lead : initiates
    Lead ||--o{ Quotation : requests
    Quotation ||--o{ QuotationItem : contains
    Quotation ||--o| Project : converts_to

    %% PROJECT MANAGEMENT
    Project ||--o{ ProjectMember : assigns
    Project ||--o{ ProjectAssignment : scopes
    Project ||--o{ ProjectStageHistory : audits
    Project ||--o{ ProjectStageSla : times

    %% COLLABORATIVE DOCUMENTATION
    Project ||--o{ ProjectDocument : specifies
    ProjectDocument ||--o{ DocumentVersion : versions
    ProjectDocument ||--o{ DocumentSection : sections
    DocumentSection ||--o{ SectionSubmission : submits
    ProjectDocument ||--o{ EditRequest : requests_change

    %% DESIGN HANDOFF
    Project ||--o{ Design : has_screens
    Design ||--o{ DesignAssignment : assigns_designer
    Design ||--o{ DesignAsset : stores_assets
    Design ||--o{ DesignFeedback : reviews

    %% EXECUTION & TASKS
    Project ||--o{ Task : executes
    Task ||--o{ StagingItem : buffers_junior_code
    Task ||--o{ Query : asks
    Task ||--o{ Conflict : raises

    %% QA & API TOOLKIT
    Project ||--o{ TestCase : tests
    TestCase ||--o{ TestExecution : records
    TestRun ||--o{ TestExecution : groups
    TestExecution ||--o{ TestEvidence : attaches
    TestExecution ||--o{ Defect : logs
    Project ||--o{ QASignoff : closes
    Project ||--o{ ApiCollection : catalogs

    %% POC & HANDBOOK
    Project ||--o| ProjectPoc : exposes_externally
    ProjectPoc ||--o{ PocVersion : snapshots
    ProjectPoc ||--o{ PocAccessLog : audits_hits
    Project ||--o{ Handbook : delivers
```
