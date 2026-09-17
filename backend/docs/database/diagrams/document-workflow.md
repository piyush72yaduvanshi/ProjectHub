# 📄 Document & Design Workflow ERD

> Detailed ERD covering multi-authoring sections, auto-compilation, locking, formal change requests, UI designs, and customer POC handoffs.

```mermaid
erDiagram
    Project ||--|| ProjectDocument : "specification"
    ProjectDocument ||--o{ DocumentVersion : "compiled_versions"
    ProjectDocument ||--o{ DocumentSection : "contains_sections"

    DocumentSection ||--o{ DocumentSectionVersion : "version_revisions"
    DocumentSection ||--o{ SectionSubmission : "author_submissions"
    DocumentSection ||--o{ SectionReview : "tl_reviews"
    DocumentSection ||--o{ SectionFeedback : "in_line_feedback"
    DocumentSection ||--o{ SectionPermission : "access_overrides"
    DocumentSection ||--o{ EditRequest : "post_publish_changes"

    Project ||--o{ Design : "ui_designs"
    Design ||--o{ DesignAssignment : "designer_screens"
    DesignAssignment ||--o{ DesignAsset : "mockup_files"
    Design ||--o{ DesignVersion : "prototype_revisions"
    Design ||--o{ DesignFeedback : "visual_comments"

    Project ||--o| ProjectPoc : "customer_poc"
    ProjectPoc ||--o{ PocVersion : "milestone_snapshots"
    PocVersion ||--o{ PocApproval : "manager_signoffs"
    ProjectPoc ||--o{ PocAccessLog : "client_access_audits"

    Project ||--o| Handbook : "compiled_handbook"
    Handbook ||--o{ HandbookVersion : "handbook_versions"
    HandbookVersion ||--o{ HandbookExport : "pdf_html_exports"
```
