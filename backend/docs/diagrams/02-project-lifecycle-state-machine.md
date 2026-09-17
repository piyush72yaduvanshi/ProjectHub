# 🔄 DIA-02: End-to-End 12-Step Project Lifecycle State Machine

> **State transition diagram showing mandatory gates, responsible roles, SLA timers, and verification requirements.**

---

```mermaid
stateDiagram-v2
    [*] --> S1_LeadIntake: BDE creates Lead

    state "Step 1: Lead Intake" as S1_LeadIntake {
        [*] --> LeadCaptured
        LeadCaptured --> RequirementsGathered: BDE enters budget & tech stack
        RequirementsGathered --> [*]
    }

    S1_LeadIntake --> S2_Quotation: Lead converted to Quotation Request

    state "Step 2: Quotation" as S2_Quotation {
        [*] --> DraftQuotation: Accounts/BDE items added
        DraftQuotation --> PendingApproval: Submitted for Manager Signoff
        PendingApproval --> Approved: Manager approves terms & payment
        PendingApproval --> Rejected: Sent back for discount adjustment
        Rejected --> DraftQuotation
        Approved --> [*]
    }

    S2_Quotation --> S3_TechnicalStudy: Mandatory Gate: Quotation APPROVED

    state "Step 3: Technical Study" as S3_TechnicalStudy {
        [*] --> FeasibilityReview: Dev Head assigns TL & Architect
        FeasibilityReview --> ArchitectureScoping: Modules & APIs scoped
        ArchitectureScoping --> DevPlanReady: Timeline & Milestone locked
        DevPlanReady --> [*]
    }

    S3_TechnicalStudy --> S4_CollaborativeDocs: Dev Head initializes ProjectDocument

    state "Step 4: Collaborative Docs" as S4_CollaborativeDocs {
        [*] --> SectionsAssigned: Scoped to FE, BE, QA Leads
        SectionsAssigned --> InDrafting: Parallel writing with AI Assistant
        InDrafting --> SectionReview: Authors submit to TL
        SectionReview --> SectionApproved: TL signs off
        SectionReview --> ChangesRequested: Revisions needed
        ChangesRequested --> InDrafting
        SectionApproved --> [*]
    }

    S4_CollaborativeDocs --> S5_AutoCompilation: All Mandatory Sections APPROVED

    state "Step 5: Auto-Compilation" as S5_AutoCompilation {
        [*] --> MergingSpecs: System merges JSON schemas & Markdown
        MergingSpecs --> MasterDocCompiled: Generates unified specification
        MasterDocCompiled --> [*]
    }

    S5_AutoCompilation --> S6_DesignHandoff: Document compiled

    state "Step 6: Design Handoff" as S6_DesignHandoff {
        [*] --> ScreenSplitting: Design Head assigns screen cards
        ScreenSplitting --> InFigmaDesign: Designers work on Figma/Assets
        InFigmaDesign --> [*]
    }

    S6_DesignHandoff --> S7_DesignCompletion: All screens assigned

    state "Step 7: Design Completion" as S7_DesignCompletion {
        [*] --> ScreensUploaded: MinIO asset uploads & Figma links attached
        ScreensUploaded --> DesignHeadReview: Design Head audits against PRD
        DesignHeadReview --> DesignApproved: Full screen parity confirmed
        DesignApproved --> [*]
    }

    S7_DesignCompletion --> S8_Verification: Designs & Specs complete

    state "Step 8: Verification" as S8_Verification {
        [*] --> CrossFunctionalAudit: Dev Head + TL + QA Head review
        CrossFunctionalAudit --> VerificationPassed: Specs & Designs verified
        CrossFunctionalAudit --> VerificationFailed: Edge cases missing
        VerificationFailed --> S4_CollaborativeDocs: Sent back for fixes
        VerificationPassed --> [*]
    }

    S8_Verification --> S9_PublishAndLock: Verification PASSED

    state "Step 9: Publish & Lock" as S9_PublishAndLock {
        [*] --> DocLocked: Status = PUBLISHED, isLocked = true
        DocLocked --> HashComputed: SHA-256 integrity hash generated
        HashComputed --> [*]
    }

    S9_PublishAndLock --> S10_Execution: Immutable specs handed to Devs

    state "Step 10: Execution & Staging" as S10_Execution {
        [*] --> TasksGenerated: Tasks & Subtasks assigned
        TasksGenerated --> DevCoding: Junior & Senior Devs build features
        DevCoding --> StagingBuffer: Junior commits to StagingItem
        StagingBuffer --> SeniorMerge: Senior TL tests & merges code
        SeniorMerge --> FeatureCompleted: Code ready for QA
        FeatureCompleted --> [*]
    }

    S10_Execution --> S11_QA: Feature submitted to QA Run

    state "Step 11: QA & API Testing" as S11_QA {
        [*] --> TestRunStarted: QA executes TestCases
        TestRunStarted --> DefectFound: Bug logged with MinIO evidence
        DefectFound --> S10_Execution: Bug assigned back to Dev
        TestRunStarted --> ZeroDefectsAchieved: All tests PASSED
        ZeroDefectsAchieved --> QASignoffDone: QA Lead signs off
        QASignoffDone --> [*]
    }

    S11_QA --> S12_DeliveryAndPOC: QA Signoff Done

    state "Step 12: Delivery, POC & Handbook" as S12_DeliveryAndPOC {
        [*] --> HandbookCompiled: PDF deliverable compiled from published spec
        HandbookCompiled --> CustomerPocActive: Secure token hash portal generated
        CustomerPocActive --> ClientReview: Client views approved milestones only
        ClientReview --> Delivered: Project completed & closed
        Delivered --> [*]
    }

    S12_DeliveryAndPOC --> [*]

    %% Post-publish edit requests branch
    S9_PublishAndLock --> EditRequestWorkflow: Client / Team requests scope change
    state "Post-Publish Edit Request" as EditRequestWorkflow {
        [*] --> RequestSubmitted: Requester details change justification
        RequestSubmitted --> DevHeadApproved: Dev Head evaluates timeline/cost
        DevHeadApproved --> TempUnlocked: Specific section unlocked for editing
        TempUnlocked --> ReVerification: Re-compiled and Re-locked
        ReVerification --> [*]
    }
    EditRequestWorkflow --> S9_PublishAndLock
```
