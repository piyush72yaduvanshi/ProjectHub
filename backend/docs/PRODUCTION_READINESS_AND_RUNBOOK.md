# ProjectHub Production Readiness, Architecture & Operations Runbook

## 1. System Architecture
- **Backend:** Fastify 5 (ESM) + Prisma 6 + PostgreSQL 16 + Redis + MinIO (S3-compatible object storage) + `@fastify/websocket` (`/api/v1/ws`).
- **Frontend:** React 19 + Vite 8 + Tailwind CSS v4 with route-level `React.lazy` code splitting.
- **Identities:** Strict separation across Platform Admins (`PlatformAdmin`), Tenant Users (`User` scoped by `companyId`), and Customer Portal Users (`CustomerAccount` scoped by `companyId` + `clientId`).

## 2. Security & Tenant Isolation
- **CORS:** Allowlist configured via `CORS_ORIGIN`.
- **Headers:** `@fastify/helmet` with strict CSP and HSTS enabled in `NODE_ENV=production`.
- **Rate Limiting:** Sliding-window per-IP rate limiting via `observability.js` (`RATE_LIMIT_AUTH_MAX` on auth routes, `RATE_LIMIT_MAX` on API routes).
- **Secrets:** `env.js` validates all env vars via Zod and rejects default dev `JWT_SECRET` in `NODE_ENV=production`. API keys (`ApiKey`) and webhook signing secrets (`WebhookEndpoint`) are stored as SHA-256 digests.

## 3. Health Probes & Monitoring
- `GET /api/v1/health/live` — Liveness probe (no external dependencies).
- `GET /api/v1/health/ready` — Readiness probe verifying PostgreSQL (`SELECT 1`), Redis (`PING`), and MinIO (`bucketExists`).
- `GET /api/v1/health` — Full status + WebSocket count + in-memory API request/error/latency metrics.
- `GET /api/v1/admin/operations/overview` — Super Admin infrastructure telemetry & `BackgroundJobRun` history.

## 4. Backup & Disaster Recovery
- **RPO Target:** 24 hours (daily automated `pg_dump` + MinIO bucket replication/sync); 15 min if WAL archiving is enabled in managed PostgreSQL.
- **RTO Target:** < 60 minutes using `./scripts/restore-db.sh` into an isolated target DB and `mc mirror` for MinIO.
- **Scripts:**
  - Backup: `./scripts/backup-db.sh ./backups` (creates `.dump` + `.sha256` checksum).
  - Restore: `TARGET_DATABASE_URL=... ./scripts/restore-db.sh ./backups/<file>.dump` (always verify into an isolated DB before cutover; never run `prisma migrate reset` in production).

## 5. Production Deployment Checklist
1. Set `NODE_ENV=production`, strong `JWT_SECRET`, `DATABASE_URL`, `REDIS_*`, `MINIO_*`, `CORS_ORIGIN`, `APP_URL`.
2. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` for live emails.
3. Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` for live payments.
4. Run `npx prisma migrate deploy` (non-destructive) and verify `/api/v1/health/ready` returns `200`.
