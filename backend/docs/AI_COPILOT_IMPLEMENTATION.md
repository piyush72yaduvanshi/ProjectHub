# Copilot implementation contract
The existing AIRequest/AIRateLimit tables are reused; no new Prisma schema changes. Apply the original migrations before enabling the feature. Both modes are draft-only. Default local-rules mode is deterministic (offline), not generative AI. OpenAI mode requires PROJECTHUB_AI_EXTERNAL=true and OPENAI_API_KEY in backend environment; set PROJECTHUB_AI_MODEL if needed. Model calls are opt-in on each UI request, and fixed to https://api.openai.com/v1/chat/completions. Do not put provider secrets in the frontend or Git history. Confirm tenant permission to transfer data externally.
 
| Method | Path | Result |
|---|---|---|
| GET | /api/v1/tenant/ai/capabilities | Tool list, quota and external availability |
| POST | /api/v1/tenant/ai/projects/:projectId/draft | {action,notes,useExternal}; draft text, metadata, metrics and requestId |
| GET | /api/v1/tenant/ai/projects/:projectId/history | Last 30 own requests, metadata only |

Auth uses existing tenant authentication + projects.read permission. Draft/history only available to project owner and company admins (strict initial policy); project and attached records are scoped to the authenticated company, never the client body. No prompt/output retention in AIRequest; only action/provider/status/timestamps/token usage and sanitized failure details. Quotas use a PostgreSQL transaction, per UTC day: 100 attempts/tenant and 25/user, including failed generation. Risk action is always local. Customer external payload excludes notes, internal task titles and defect details; review generated text before release.

Input action is one of requirements, quotation, architecture, documentation, tasks, qa, risk, customer, ask. notes limit 4000 characters. The provider has a 20s timeout; client timeout 35s. Error statuses: 400 invalid, 401 unauthenticated, 403 insufficient project read permission, 404 inaccessible/unknown project, 429 daily limit, 503 provider disabled/quota unavailable, 502 generation failed.

Tests: npm run test:copilot (12 tests: pure engine/mocked provider + Fastify inject with mock persistence and authentication). They are not real-DB integration tests. Frontend build and Prisma validate/generate run locally. Docker/PostgreSQL/Redis/MinIO production startup, model call with a real key, complete pre-existing module acceptance and full permission policy are pending. The video runs the standalone sample demo, not the live full stack.
