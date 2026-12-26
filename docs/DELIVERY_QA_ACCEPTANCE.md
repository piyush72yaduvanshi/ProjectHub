# Delivery & QA workspace — v1.5 increment

## Implemented scope
- Project-scoped epics and a single epic assignment per work item.
- Same-project prerequisite relationships with cycle detection, graph bound (5,000 edges), and transactional enforcement in board and legacy task-status updates.
- Code review records reference an explicit GitHub PR URL (no GitHub fetch, sync, or deployment); design handoff references an approved same-project design version. Independent reviewer required. Review changes use optimistic concurrency.
- Draft release plans, selected work items and QA run, submit/return/independent approve/manual release. Approval and release both revalidate completed items, dependencies, approved reviews for every item, current approved design versions, passing active-run evidence, unresolved defects, and latest approved signoff for the exact run. Final project closure requires a released plan and no outstanding work. Existing unbound signoffs do not qualify.
- Project-level QA access now uses tenant/member/assignment scope and explicit-deny policies. Test cases, selected run cases, execution, completion, defect lifecycle and signoffs have validation and transactional audit records. QA run completion alone does not mean tests passed.
- Design library supports Figma prototype references, immutable version submissions, exact-version independent review and scoped access. Private same-tenant files may be explicitly attached by their original uploader via API; no automated Figma fetching or file-storage migration.
- Board tabs use real API data, not mock records. The original QA tab uses the same component. Delivery planning is shown only for task-authorized users; write actions are gated by capabilities. RAG retrieves recent authorized epic/release/QA-run metadata with citations, external provider still off by default.

## Verification and migration
- Migration is additive; do not reset existing production data. Back up and rehearse on staging. Legacy signoffs without a run need fresh evidence. Composite keys prevent cross-project task/release relationships; release and review writes recheck project policy. The role template adds delivery.manage to new Development Head roles; existing roles need explicit permission assignment.
- Local unit tests plus production frontend build. The isolated CI is the evidence for clean PostgreSQL migrations, authenticated cross-tenant acceptance, browser integration and smoke load. Actual 100,000-user validation remains NOT RUN; use the existing staging harness only after authorized staging is provisioned.
- UI lists are bounded (200 tasks, 50 epics, 500 links/dependencies, 100 reviews, 30 releases, 30 recent runs); larger organizations need cursor pagination / filters. Release plans max 100 items, QA run max 100 cases. Manual reviews and release records are evidence, not authenticated GitHub merge checks, deployed artifact attestations, automated test execution or coverage.

## Remaining before commercial launch
- Live GitHub/CI webhook integration, PR status synchronization, artifacts, infrastructure/environment observability and automated QA coverage.
- Role-specific dashboards and dedicated learning, mentorship, design system, richer asset search, org reporting, time logs/capacity, calendar/document and customer support/meeting workflows; remaining BDE and finance UX parity with supplied reference screens.
- Full legacy endpoint authorization review; production secrets/backup/restore, monitoring, incident and disaster recovery drills, real staging traffic and capacity tests, commercial provider and customer acceptance.
- The reference designs are feature acceptance inputs, not proof of exact visual parity. This increment does not certify production readiness or completion of every advanced module.
