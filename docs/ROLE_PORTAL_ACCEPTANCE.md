# Role portal upgrade — v1.4 increment

The user-supplied role/ER images are requirements, not verified implementation screenshots.
This increment keeps existing application modules and adds the following functionality.

| Role | New behavior | Remaining product scope |
|---|---|---|
| Super Admin | Existing platform core; tenant routing denies platform-only tokens | Platform-level analytics and billing operations audit |
| Company Admin | Real scoped metrics, role templates, work directory, sprint/issue tools | Organization-wide onboarding and policy lifecycle audit |
| BDE | Lead pipeline aggregates, follow-ups, quote metrics, role assistant | Full sales pipeline automation, conversion and proposal workflow E2E |
| Accounts | Project ledger invoice/receipt/expense, amount/currency checks, idempotency, audit, role assistant | Tax invoices, credit notes, refund/reconciliation, regulated payment-provider integration |
| Dev Head | Project/task metrics, issue editing, sprint board, project knowledge | Cross-project dependencies, release approval and capacity planning |
| Backend/Frontend heads | Permission-scoped work, tasks and project evidence | Separate telemetry, CI/CD, design handoff and repository integrations |
| QA head | Test/defect aggregates and project-scoped RAG | Automated test suites, run history, environments and actual coverage integration |
| Design head | Design aggregates, permitted design evidence | Asset version management, brand system and approvals workflow E2E |
| Developers / juniors | Assigned tasks, deadlines, sprint tools, limited project evidence | Mentorship, learning plans, commit integrations |
| Customer | Separate revocable session, authorized project summaries, published docs, quotation response, support and invoice balance | File downloads, meetings, payments and notification preferences E2E |

## Security and AI
- Access uses active same-tenant roles, project membership/assignment and explicit deny, not role labels. Starter role templates require an administrator to choose/apply grants.
- Local lexical retrieval uses authorized aggregates or project evidence chunks; no model write tools. Reference excerpts are returned with answers. It is not semantic/vector retrieval; role assistant never calls external model. Optional project external model remains disabled by default; cited model responses need human verification. Prompt filters are defense in depth, not a guarantee; authorization happens before retrieval.
- Shared daily AI request count is limited to 25 per user and 100 per tenant; no raw questions in the new request audit entries. Existing customer sessions must log in again to use the new revocation checks.
- Append-only operational finance ledger records manually entered receipts; it never transfers money or claims statutory/tax compliance. No currency mixing; customer sees only current authorized project's client invoices.
- Existing legacy routes need continued security review. Dashboard aggregates are live database queries, not fake sample KPIs.

## Acceptance and scale
Run backend workspace suite and frontend build, then required CI browser and isolated k6 smoke. Browser fixtures exercise real database tenant boundaries, role and project retrieval, customer tokens, follow-ups, ledger constraints and replay. Do not infer full feature coverage or 100,000 concurrent-user capacity from smoke results.
For future distributed load testing use scripts/load/README.md and k6 operator template on authorized staging only. Require real tenant- and role-mixed journeys, p95/p99, resource saturation and error thresholds, soak and recovery tests; retain independent evidence.

## Fresh database migration parity
Acceptance CI exposed 17 previously declared Prisma models without migration tables (customer, support, chat, calendar, webhooks, automation, platform settings, background jobs). The additive reconciliation migration creates missing tables, enums and indexes without resetting existing databases. Existing environments with partial or manually changed schemas require reviewed migration and backup before deployment.
