# ProjectHub — Multi-Tenant SaaS Project & Operations Platform

ProjectHub is a full-stack multi-tenant SaaS platform built with **Fastify 5 + Prisma + PostgreSQL 16 + Redis + MinIO** on the backend and **React 19 + Vite + Tailwind CSS** on the frontend.

---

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
