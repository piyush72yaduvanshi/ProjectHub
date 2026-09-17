# 🌊 FLOW-04: Design Handoff & Screen Review Workflow

> **Steps 6 & 7: Design Head screen splitting, Figma asset uploads to MinIO, and screen-by-screen approval.**

---

```mermaid
flowchart TD
    Start(["Project Document Auto-Compiled"]) --> AdvanceStage["Advance Stage to DESIGN_HANDOFF"]

    AdvanceStage --> SplitScreens["Design Head breaks project into 26 Screen Cards:<br/>- Screen #1: Auth & Login<br/>- Screen #2: Admin Dashboard<br/>- Screen #3: Document Editor<br/>- Screen #4: Junior Workspace"]

    SplitScreens --> AssignDesigner["Assign Screens to UI/UX Designers (DesignAssignment)"]

    AssignDesigner --> DesignerWork["Designer builds screens in Figma & exports assets:<br/>- PNG/SVG Exports<br/>- Figma Live Prototype Links"]

    DesignerWork --> UploadMinIO["Upload Asset files to MinIO Object Storage<br/>POST /api/v1/design/screens/:id/assets<br/>Create DesignAsset & FileAsset records"]

    UploadMinIO --> SubmitReview["Designer submits screen for review (status: SUBMITTED)"]

    SubmitReview --> DesignHeadAudit{"Design Head Review against PRD Specs"}

    DesignHeadAudit -->|Discrepancies Found| LogFeedback["Create DesignFeedback (type: REVISION_REQUESTED)<br/>Status back to IN_PROGRESS"]
    LogFeedback --> DesignerWork

    DesignHeadAudit -->|Fully Verified| ApproveScreen["Update Design Screen status: APPROVED"]

    ApproveScreen --> CheckAllScreens{"Are all required screens APPROVED?"}

    CheckAllScreens -->|No| AssignDesigner
    CheckAllScreens -->|Yes| AdvanceVerification["Advance Stage: DESIGN_COMPLETION -> VERIFICATION"]
```
