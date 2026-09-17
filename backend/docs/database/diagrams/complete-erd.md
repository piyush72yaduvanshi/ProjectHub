# 📊 Complete Entity-Relationship Diagram (ERD) Overview

> High-level architecture map of all core functional clusters in ProjectHub.

```mermaid
erDiagram
    %% TENANCY & IDENTITY
    Company ||--o{ User : "employs"
    Company ||--o{ Subscription : "subscribes"
    Company ||--o{ Project : "owns"
    User ||--o{ UserRole : "assigned"
    Role ||--o{ UserRole : "grants"
    Role ||--o{ RolePermission : "contains"
    Permission ||--o{ RolePermission : "defines"

    %% BILLING
    Plan ||--o{ Subscription : "packages"
    Subscription ||--o{ Invoice : "bills"
    Invoice ||--o{ Payment : "settles"

    %% CRM & QUOTATIONS
    Client ||--o{ Lead : "originates"
    Lead ||--o{ Quotation : "quotes"
    Lead ||--o{ Project : "converts_to"

    %% PROJECT MANAGEMENT
    Project ||--o{ ProjectMember : "staffed_by"
    Project ||--o{ ProjectAssignment : "scoped_by"
    Project ||--o{ ProjectStageHistory : "tracks_stages"
    Project ||--o{ ProjectStageSla : "measures_slas"

    %% DOCUMENTATION & DESIGN
    Project ||--|| ProjectDocument : "specifies"
    ProjectDocument ||--o{ DocumentSection : "contains"
    DocumentSection ||--o{ DocumentSectionVersion : "versions"
    DocumentSection ||--o{ EditRequest : "governs_changes"
    Project ||--o{ Design : "visualizes"
    Design ||--o{ DesignAssignment : "assigns_screens"

    %% EXECUTION & QA
    Project ||--o{ Task : "executes"
    Project ||--o{ StagingItem : "pre_merges"
    Project ||--o{ Query : "clarifies"
    Project ||--o{ Conflict : "resolves"
    Project ||--o{ TestCase : "verifies"
    TestCase ||--o{ TestExecution : "tests"
    TestExecution ||--o{ Defect : "identifies"
    Project ||--o{ QASignoff : "certifies"

    %% CLIENT PORTAL & HANDBOOK
    Project ||--o| ProjectPoc : "exposes_poc"
    Project ||--o| Handbook : "generates"
    Project ||--o| ProjectChat : "communicates"
```
