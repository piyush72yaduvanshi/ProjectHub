# v2.8 — QA automation evidence and learning resources

## Code and workflow
- Authorized project QA readers can access the environment inventory and paginated, filterable automation report history. QA managers can register and retire environments with stale-update protection. There is a bounded inventory of 100 environments; historical reports remain linked to retired environments.
- QA managers enter or import JSON summaries through the real project board. A report contains the suite, exact commit SHA, timestamps, passed/failed/skipped counts and optional covered/total line counts. Outcome is derived and impossible counts, dates, coverage or scope are rejected. Scoped request IDs are replay-safe for the same actor and identical summary within the accepted 90-day time window; conflicting reuse is rejected. Database constraints also guard counts, coverage, outcome and project/environment FK integrity. Reports are immutable and have transactional audit entries.
- Reports are **operator-provided evidence**, not a CI job runner, signature verification of the report, live uptime monitoring, branch protection, or a delivery gate. The existing signed GitHub webhook surface remains separate. Never equate any report with production release qualification.
- Project learning library: authorized mentors publish plain-text guides, exercises and courses, and archive with stale-write protection. Project contributors create linked learning goals and later submit evidence for independent mentor review. Archived resources disappear from the active catalog, cannot be used to create new goals, and remain readable from existing authorized learner goals or by mentors who can manage the library. The library supports up to 200 active publications per project. No external content is fetched; course progress is tracked through the existing goal lifecycle rather than claiming completion of third-party courses.
- Role-aware bounded and paginated corpus RAG now include recorded QA automation summaries and active published learning resources only under their corresponding project read permissions. Report source text identifies operator-provided evidence, limits coverage to the reported lines, and does not imply release approval. Archived material, individual learner submissions and mentor feedback are not indexed. Existing external AI opt-in and citation validation are unchanged.
- New additive Prisma migration requires ordinary reviewed deployment and backup/restore testing. Existing roles, permission keys and release evidence gates are not relaxed. No staging/production deploy has been performed.

## Release acceptance inventory
| Area | Existing implementation / qualification boundary |
|---|---|
| Super/Company Admin | Organizations, members, roles, permissions, sessions, audit, project lifecycle; actual signed role-journey acceptance remains required |
| BDE / Accounts | Intake, leads/follow-ups, quotations, invoice/receipt/credit/refund ledger, manual reconciliation; bank imports, payment gateway actions and jurisdiction-specific statutory tax billing require separate integration and legal review |
| Development heads / team leads | Sprints, backlog, tasks, workflow rules, code review, capacity and portfolio forecasting, releases, document review and publish; calendar/leave-aware scheduling, live SCM automation and delivery integration verification are outstanding |
| QA / testing | Test cases and executions, defects, signoff, releases, manual report import and coverage/environment inventory; automated signed runner/artifact ingestion and live environment checking are outstanding |
| Design | Design asset library, versions, reviews and approved design tokens; external design platform sync and richer brand-kit asset workflows remain outstanding |
| Developer / junior developer | Assigned work, logs, collaboration, mentorship and learning resources; external course/repository sync not implemented |
| Customer | Explicit customer-project scope, quotations, invoices, shared resources, meetings and support; actual external notifications and provider workflow must be verified |
| Assistant | Authorized record-only default; opt-in vector retrieval, corpus pagination/ANN and citations; live provider and scheduled cache cleanup verification pending |
| Scale and operations | Isolated CI, distributed HTTP/WS/combined target/soak harness and signed launch gate; actual measurements, staging, operational acceptance, independent audit and production release pending |

This is not an exhaustive claim of screenshot-by-screenshot parity or 100% completion. The role-specific reference images describe additional breadth, and provider/real-infrastructure-dependent behavior cannot be accepted using synthetic CI output. Consult the existing signed release gate and v2.4/v2.6 launch documents. No external event execution, bank/provider operation or production configuration is approved by this change.

## Tests
Backend unit/API checks include strict input, derived outcome, replay, scoped queries, non-mentor denial, bounded and paginated RAG permissions. Isolated real browser acceptance exercises environment creation, report import, conflicting replay, retirement, coverage UI, project isolation, mentor publishing, learning goal linkage and archived resource reads. These tests use synthetic data, not measured QA or production evidence.
