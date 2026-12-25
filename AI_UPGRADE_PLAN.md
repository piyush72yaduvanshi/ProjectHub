# ProjectHub AI modernization — v1.1 candidate
**Academic major-project demo and startup foundation.** Source baseline: uploaded ProjectHub-main.zip (archive commit d6dd3485a50cc86b477f2a49fb389f07f3d9255a), PRD v1.2, Complete System Design Blueprint, Technical Overview and Review–1 synopsis. This is a staged engineering upgrade, not a claim that every original feature is production-ready.

## 1. Audit and product direction
ProjectHub's differentiated workflow connects intake, quotation, study, role-scoped documentation, design, verification, publish/lock, execution, QA and customer delivery. Preserve this workflow and build intelligence into the actual approval gates. Existing source contains React/Vite pages and Fastify modules for tenant identity, project management, lifecycle, execution, QA, customer portal, billing, notifications, and support. Prisma already declares AIRequest and AIRateLimit, but the uploaded server did not register a dedicated AI route. The backend Dockerfile was empty. A platform operations repository still explicitly returns mock job data; the broader code and data boundaries need integration testing.

## 2. This candidate's additions
| Area | Implemented in this candidate | Verification |
|---|---|---|
| Copilot | Nine project actions: requirements, quotation outline, architecture, documentation, sprint plan, QA, risk, customer summary, Q&A | Unit tests and local interactive demo |
| Real provider | Optional OpenAI connection, server-side key, bounded input/output, timeout, explicit user opt-in; local rules default | Mock provider tests; real provider not called |
| Governance | Auth + projects.read permission; owner or tenant admin; tenant/project-scoped queries; daily 25 user / 100 tenant request quota; AIRequest metadata, token counts when returned | Mocked Fastify route tests, no live database |
| Safe output | Plain-text draft only; no direct stage update, save, publish, approval or send from AI route; editor transfer is explicit | Unit tests and browser checks |
| UI | Copilot tab in project workspace, action cards, notes, preview, risk metrics, clipboard and editor transfer; workspace shell adjustments | Vite production build |
| Offline demo | One-file browser demo driven by same pure local engine, sample review gates, fake projects, task changes, external-safe preview | Browser automation, desktop and mobile width |
| DevOps | Backend Dockerfile populated; test command and CI hook | Source check, Docker build not executed here |

## 3. AI actions by lifecycle stage
| Phase | Current action | Product evolution |
|---|---|---|
| Intake | Requirements draft; acceptance criteria and clarifying questions | Speech-to-text meeting capture, email/CRM ingestion, requirement extraction with source timestamps and explicit consent |
| Quotation | Estimate outline and assumptions without invented price | Work-breakdown estimation with historical effort ranges, approval, pricing rules and confidence ranges |
| Study | Architecture draft and requirements analyst | Retrieve approved similar internal projects; suggest integration, schema, acceptance criteria; highlight contradictions |
| Documentation | Technical specification draft with explicit editor transfer | Section-level permissions, document retrieval/citations, version diff and review suggestions; export handbook with sources |
| Design | Architecture and requirements descriptions | User flow/UX brief, accessibility checklist, design handoff validation; keep actual design review separate |
| Verification | Review-required outputs | Detect missing acceptance criteria and mismatched API/DB semantics; cite exact section and propose fix |
| Execution | Sprint planner, risk radar, Q&A | Dependency graph, workload recommendations, task extraction, safe action queue and due-date reminders |
| QA | Seven test-scenario categories | OpenAPI-aware test-case and contract generation; run in isolated test environment; human triage and QA signoff |
| Delivery | External-safe customer draft | Source-approved POC snapshots, changelog and handover checklist; manager approves before release |

## 4. AI service architecture
Browser -> Fastify authenticated route -> validate action/notes -> tenant-scoped project owner/admin guard -> transactional quota reservation -> bounded project snapshot from PostgreSQL -> local rule engine or explicitly enabled model -> draft plus source scope/metrics -> metadata-only AIRequest record -> human review and existing workflow. The local rule engine does not use an LLM. Model drafting is not reliable enough to execute writes automatically. Provider failures surface an error instead of masquerading as model success.

Risk scoring: min(100, 15 x overdue open tasks + 20 x blocked tasks + 25 x unresolved high/critical defects + 25 if the project target has passed). Low 0–24, medium 25–59, high 60–100. This is an explainable heuristic, not a probability or forecast. The current snapshot is capped at 100 tasks and 100 defects, and flags sampling. Production should calculate exact aggregate database counts and validate weights with pilot data.

## 5. Roadmap (prioritized)
**P0 — academic demo and trusted core:** run the full Docker stack; verify dependency install, migration, seeding, authentication, tenant isolation and workflow gates. Validate each new route with real PostgreSQL transactions. Add full project-member/section access policy with deny rules. Confirm pricing and provider configuration, and no secret leakage. Establish seed and reset scripts. Replace existing background-job mock with a real job queue or explicit unsupported state.
**P1 — startup MVP:** implement tenant-scoped document chunking, PostgreSQL/pgvector retrieval with project/section ACL filtering before similarity ranking; require citations in grounded answers. Store embedding model metadata, versions and deletion lifecycle. Add task/QA draft structured schemas, explicit approval and idempotent writes. Use Redis/BullMQ for asynchronous generation, retry, cancellation, dead-letter queues and idempotency. Add organization dashboard and tenant-level AI budget controls, token/usage accounting and retention controls. Validate customer POC publication and revoke access; strengthen auditing.
**P2 — enterprise intelligence:** opt-in meeting transcription, issue discussion summaries, integrations (GitHub, calendar, CRM), delivery risk analysis calibrated against historical data, human-confirmed workload suggestions and organization-level multi-project insights. Use event-triggered rules for reminder drafts; never autonomously promise dates or change customer commitments.
**P3 — commercial launch:** onboard 2–3 design partners with agreed data/document policies; measure time-to-draft, rejection/edit rate, missed gate count, provider cost, customer feedback. Set plan entitlements based on measured usage. Add monitoring, restore drills, load and security testing, privacy review, support workflow and release rollback before a public rollout.

## 6. MVP acceptance criteria
- No tenant data leakage: authenticated user from tenant A cannot retrieve project B via IDs, history, files, AI prompt context or caches. Test against real DB and role matrix.
- Human control: generated drafts are explicitly labeled; no state mutation until user confirms and the existing API enforces authorization and stage restrictions.
- Reliability: run frontend build/lint, Prisma validate/generate/migrate, API tests, E2E tests with real services and browser role flows.
- AI correctness: compare drafts against approved requirements; unknown questions explicitly abstain; test malicious prompt injection and cross-tenant retrieval; assess hallucinations with real configured model.
- Usability: clear current stage, next decision, risk explanation, and preview; test keyboard and mobile.
- Cost: request quota in candidate; production needs subscription entitlements, exact metering, spend thresholds and billing checks.
- Customer visibility: manager-approved snapshots only; revoke/expire links and omit confidential internals.
- Startup launch decision requires full acceptance evidence; this candidate is not production-certified.

## 7. Run
See README, demo/README.md and backend/docs/AI_COPILOT_IMPLEMENTATION.md. For academic demonstration, open demo/ProjectHub_Interactive_Demo.html locally. For full stack, supply real infrastructure and environment values. No external model credentials are included.
