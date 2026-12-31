# ProjectHub — Multi-Tenant SaaS Project & Operations Platform

ProjectHub is a full-stack multi-tenant SaaS platform built with **Fastify 5 + Prisma + PostgreSQL 16 + Redis + MinIO** on the backend and **React 19 + Vite + Tailwind CSS** on the frontend.

---

## Desktop client (Windows, Linux, macOS)

The online native desktop client lives in [desktop/](desktop/README.md). It connects to the same secure hosted portal and uses the existing authentication and role permissions. Platform CI packages are unsigned and unpublished; follow the desktop acceptance and signing checklist before release.

## Quick Start (Local Docker Development & Testing)

### 1. Infrastructure Services (Docker)
Ensure Docker containers are running:
- **PostgreSQL 16:** `localhost:5433` (`projecthub_db`)
- **Redis:** `localhost:6381`
- **MinIO:** `localhost:9100` (Console: `localhost:9101`)

### 2. Backend Setup
```bash
cd backend
cp .env.example .env   # Configure Docker DB/Redis/MinIO & Razorpay test keys
npm install
npx prisma migrate deploy
npx prisma generate
node src/server.js     # Runs on http://localhost:5000
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npx vite --port 5174   # Runs on http://localhost:5174
```

### 4. Super Admin & Configurable Subscription Plans
1. Open `/admin/login` and sign in with your seeded Super Admin (`admin@projecthub.com`).
2. Navigate to **`/admin/plans`** to **Create**, **Edit** (pricing, trial days, visibility), **Activate / Archive**, and **Configure Plan Limits** (`MAX_USERS`, `MAX_PROJECTS`, `MAX_STORAGE_MB`, etc.).
3. Active public plans automatically appear in the Tenant Billing Portal (`/workspace/billing`) for subscription upgrades and Razorpay checkout.

### 5. Razorpay Test Mode & Webhooks
- Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in `backend/.env` using Razorpay Test Keys (`rzp_test_...`).
- When `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set, `/api/v1/tenant/billing/checkout` creates real Razorpay Test Orders and verifies HMAC-SHA256 signatures server-side.
- Webhook endpoint: `POST /api/v1/webhooks/razorpay` (validates `x-razorpay-signature` and enforces idempotency via `BillingEvent`).

### 6. Production Deployment
See [backend/docs/PRODUCTION_READINESS_AND_RUNBOOK.md](backend/docs/PRODUCTION_READINESS_AND_RUNBOOK.md), [backend/.env.production.example](backend/.env.production.example), and [frontend/.env.production.example](frontend/.env.production.example) for the complete 17-step production cutover checklist, backup/restore scripts, and security configuration.

## AI upgrade candidate v1.1
Start with the **offline interactive demo**: open `demo/ProjectHub_Interactive_Demo.html` in a modern web browser. It uses synthetic data, the shared rules engine, and simplified local approval interactions; it requires no backend or credentials. These are not live tenant records.

For the full-stack application, configure the existing Docker services using the ports in backend/.env.example:
```sh
cd backend
cp .env.example .env
docker compose up -d
npm ci
npx prisma migrate deploy
npx prisma generate
npm run seed
npm run test:copilot
npm run dev
```
In another terminal:
```sh
cd frontend
npm ci
npm run build
npm run dev -- --port 5174
```
Create/sign in to a tenant, open a project as its owner or tenant admin, choose **AI Copilot**, generate a draft, and explicitly transfer it to the study/document editor or copy it. Set PROJECTHUB_AI_EXTERNAL=true and provide a server-side OPENAI_API_KEY only after permission to send project data externally. Local rules run without keys.

Read [AI upgrade audit and roadmap](AI_UPGRADE_PLAN.md) and [Copilot API contract](backend/docs/AI_COPILOT_IMPLEMENTATION.md). This is a validated upgrade candidate with focused tests, not a production-readiness certification; real infrastructure and complete regression/UAT are still required.

### Agile Workspace & project knowledge assistant (v1.2)
Open **My Role Workspace** or **Projects → Agile & AI** to access the permission-scoped Kanban, sprint planner, and read-only project assistant. Apply the additive sprint migration with `npx prisma migrate deploy` and regenerate Prisma before serving the new API. Local lexical evidence retrieval works without provider credentials. For optional model synthesis configure `PROJECTHUB_AI_EXTERNAL=true`, `PROJECTHUB_RAG_EXTERNAL=true`, `OPENAI_API_KEY` and `PROJECTHUB_AI_MODEL` server-side; only a tenant admin or project owner may explicitly opt in. Never commit credentials.

See [workspace implementation and security notes](backend/docs/WORKSPACE_V12.md) and [reference-design coverage / 100k concurrent user roadmap](docs/PRODUCT_COVERAGE_AND_SCALE.md). Capacity is an **unverified design target**, not a benchmark result.
