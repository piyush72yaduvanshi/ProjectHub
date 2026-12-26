# ProjectHub Production Readiness, Architecture & Operations Runbook

## 1. System Architecture
- **Backend:** Fastify 5 (ESM) + Prisma 6 + PostgreSQL 16 + Redis + MinIO (S3-compatible object storage) + `@fastify/websocket` (`/api/v1/ws`).
- **Frontend:** React 19 + Vite 8 + Tailwind CSS v4 with route-level `React.lazy` code splitting.
- **Identities:** Strict separation across Platform Admins (`PlatformAdmin`), Tenant Users (`User` scoped by `companyId`), and Customer Portal Users (`CustomerAccount` scoped by `companyId` + `clientId`).

## 2. Security & Tenant Isolation
- **CORS:** Allowlist configured via `CORS_ORIGIN`.
- **Headers:** `@fastify/helmet` with strict CSP and HSTS enabled in `NODE_ENV=production`.
- **Rate Limiting:** Production shared Redis fixed-window per-IP rate limiting via `observability.js` (`RATE_LIMIT_AUTH_MAX` on auth routes, `RATE_LIMIT_MAX` on API routes).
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
  - Restore: `PROJECTHUB_RESTORE_ACK=ISOLATED_EMPTY_TARGET TARGET_DATABASE_URL=... bash scripts/restore-db.sh ./backups/<file>.dump` (always verify into an isolated DB before cutover; never run `prisma migrate reset` in production).

## 5. Production Deployment Checklist
1. Set `NODE_ENV=production`, strong `JWT_SECRET`, `DATABASE_URL`, `authenticated REDIS_URL`, `MINIO_*`, `CORS_ORIGIN`, `APP_URL`.
2. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` for live emails.
3. Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` for live payments.
4. Run `npx prisma migrate deploy` (non-destructive) and verify `/api/v1/health/ready` returns `200`.


---

## MinIO / Object Storage Backup & Recovery
- Enable bucket versioning on `projecthub-docs` and `projecthub-assets`:
  ```bash
  mc alias set prod https://<MINIO_HOST>:9000 <ACCESS_KEY> <SECRET_KEY>
  mc version enable prod/projecthub-docs
  mc version enable prod/projecthub-assets
  ```
- Scheduled off-site mirror backup:
  ```bash
  mc mirror --overwrite prod/projecthub-docs s3-dr/projecthub-docs-backup
  mc mirror --overwrite prod/projecthub-assets s3-dr/projecthub-assets-backup
  ```
- Recovery into staging/new bucket:
  ```bash
  mc mirror s3-dr/projecthub-docs-backup prod/projecthub-docs
  ```

## 17-Step Go-Live Deployment Checklist
1. **Infrastructure prerequisites:** Provision Linux/container host(s) with Docker, Node.js 22+, TLS termination (Nginx/Caddy/ALB).
2. **DNS & domain setup:** Point `app.<domain>` (frontend) and `api.<domain>` (backend) with A/AAAA/CNAME records.
3. **HTTPS setup:** Configure TLS 1.2+/1.3 certificates (Let's Encrypt or cloud ACM) and HSTS at ingress.
4. **Environment configuration:** Copy `backend/.env.production.example` -> `backend/.env` and `frontend/.env.production.example` -> `frontend/.env.production`; generate 64-char `JWT_SECRET` (`openssl rand -hex 32`); set explicit `CORS_ORIGIN` and `APP_URL`.
5. **Database provisioning:** Provision PostgreSQL 16 with TLS (`?sslmode=require`) and automated snapshots.
6. **Redis provisioning:** Provision Redis 7+ with persistence/auth as required.
7. **MinIO / S3 provisioning:** Provision MinIO/S3, create `projecthub-docs` and `projecthub-assets`, enable versioning, and rotate root credentials.
8. **Email provider configuration:** Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` and verify SPF/DKIM/DMARC.
9. **Payment provider configuration:** Configure live `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and register `https://api.<domain>/api/v1/webhooks/razorpay` in Razorpay Dashboard.
10. **Database migration:** Run `npx prisma migrate deploy && npx prisma migrate status` from `backend/`.
11. **Backend deployment:** Start `node src/server.js` (or container image) behind reverse proxy; confirm `NODE_ENV=production`.
12. **Frontend deployment:** Build with `VITE_API_BASE_URL=https://api.<domain>/api/v1 npm run build` (or `frontend/Dockerfile`) and serve static assets with SPA fallback.
13. **Health checks:** Verify `GET /api/v1/health/live`, `GET /api/v1/health/ready`, and `GET /api/v1/health` return `200 OK`.
14. **Smoke tests:** Verify Admin login, Tenant login, project creation, file upload/download, and analytics CSV export.
15. **Backup verification:** Run `./scripts/backup-db.sh` and verify checksum + isolated restore via `./scripts/restore-db.sh`.
16. **Monitoring activation:** Wire `/api/v1/health/live` & `/ready` into uptime/alerting and ship Pino JSON logs to log aggregator.
17. **Post-deployment checks:** Monitor 5xx rate, auth failures, and webhook delivery logs for 30 minutes after cutover.

## Rollback Procedure
1. Route ingress traffic back to the previous known-good backend/frontend release tag.
2. Only if a backward-incompatible database state occurred, restore the pre-deploy `pg_dump` into a new database and swap `DATABASE_URL` (never blindly overwrite live data).

See [v1.6 launch gates and recovery requirements](../../docs/PRODUCTION_HARDENING_V16.md).
