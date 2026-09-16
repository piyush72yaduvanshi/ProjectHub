# 🚀 Project Lifecycle & Execution ERD

> Detailed ERD covering Project stages, functional assignments, SLAs, Tasks, developer staging reviews, queries, conflicts, and QA test executions.

```mermaid
erDiagram
    Project ||--o{ ProjectMember : "members"
    Project ||--o{ ProjectAssignment : "leadership_assignments"
    Project ||--o{ ProjectStageHistory : "stage_transitions"
    Project ||--o{ ProjectStageSla : "sla_deadlines"
    Project ||--o{ ProjectEvent : "activity_feed"

    Project ||--o{ Task : "tasks"
    Task ||--o{ Task : "subtasks"
    Task ||--o{ TaskComment : "comments"
    Task ||--o{ TaskHistory : "field_audit"
    Task ||--o{ TaskAttachment : "attachments"

    Project ||--o{ StagingItem : "junior_staging"
    Project ||--o{ Query : "queries"
    Query ||--o{ QueryComment : "query_replies"
    Project ||--o{ Conflict : "conflicts"
    Conflict ||--o{ ConflictComment : "conflict_notes"

    Project ||--o{ TestCase : "test_cases"
    TestCase ||--o{ TestExecution : "executed_in"
    TestRun ||--o{ TestExecution : "run_suite"
    TestExecution ||--o{ TestEvidence : "screenshot_evidence"
    TestExecution ||--o{ Defect : "failed_bug_report"
    Defect ||--o{ DefectComment : "triage_comments"
    Project ||--o{ QASignoff : "qa_signoffs"
```
