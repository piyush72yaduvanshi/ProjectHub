# ProjectHub scale acceptance — execution guide

**Scope:** actual CI smoke runs on a disposable PostgreSQL service and loopback API. It is not a 100,000-user benchmark. Production/staging capacity must be provisioned, authorized, measured, and reviewed separately. Do not run these scripts on production or any third-party target. No real user accounts or external AI model traffic.

## CI gate
The `workspace-acceptance` job starts a test-only Fastify process registering the production auth, session notification, workspace, RAG and WebSocket routes with real Prisma/PostgreSQL migrations. It creates two isolated synthetic tenants, two browser roles plus ten distinct load identities. Chromium visits the built frontend and exercises actual HTTP requests. The 10 VU, 30-second mixed API smoke then validates scoped board retrieval, cross-tenant denial, rotating sessions and controlled write operations. CI is a small integration and regression gate only, not full application infrastructure or production scale.

## Private data fixture contract
Use a dedicated staging DB and synthetic tenant/user/project/task/session records. Obtain tokens through the normal staging login flow; do **not** extend access token lifetime or sign privileged custom tokens. Each execution VU must have a unique user/session and task, and a different-tenant project ID for denial checks. CI generates private fixtures only in runner temp storage. For staging provision data through a controlled seed/admin job with secrets stored outside Git, encrypted in transit/at rest. Produce a file on private read-only storage mounted in every generator:
```json
{
  "schemaVersion": 1,
  "baseUrl": "https://your-authorized-staging-host.example",
  "expiresAt": "YYYY-MM-DDTHH:MM:SSZ",
  "accounts": [
    {
      "tenant": "synthetic-tenant-a",
      "accessToken": "<short-lived access token>",
      "refreshToken": "<rotating refresh token>",
      "accessExpiresAt": "YYYY-MM-DDTHH:MM:SSZ",
      "projectId": "<authorized project UUID>",
      "deniedProjectId": "<other synthetic tenant project UUID>",
      "taskId": "<unique task UUID owned/authorized for this actor>"
    }
  ]
}
```
Use at least two tenants and many representative projects; ensure each project's board fits the 500-record cap and the actor's dedicated load task is returned. In large runs use realistic data volumes and role mix, and separate read-only and edit identities; mixed scenario users must have permission to move their own task and never share a mutable task. Make fixture expiry cover the run while respecting actual refresh expiry. Per-VU credentials are rotated independently; failed refresh aborts rather than retrying potentially rotated credentials. Generate fresh fixtures before every run (never reuse rotated refresh tokens). No private credentials or fixture contents in logs, command output, CI artifacts, ConfigMaps, GitHub, or public repository. Do not use a Kubernetes Secret object for the entire 100k fixture: the document can exceed object size limits. Use approved encrypted storage/PVC and access controls.

## Test profiles
1. **Smoke:** loopback only, <=100 VUs, default 10; CI sets this and exercises real sessions.
2. **HTTP distributed:** ramp 10% → 50% → target → hold → ramp down. Mean think time ~10 seconds, so 100k active VUs implies around 10k board requests/sec plus writes/session refresh/initial isolation requests, depending on observed latency. Mixed mode adds one mutation per 10 eligible iterations; uses current timestamp CAS, checks success, and does not bypass workflow/authorization.
3. **WebSocket distributed:** separate connection-capacity run with fresh sessions, actual authenticated WS upgrade, ws:connected message, bounded 4–5 minute connections and gradual churn. Measure connection counts at the gateway/app and generator resource usage. No chat mutations or provider calls. Run both separately before calibrating combined API + persistent connections. The WS script is not a full messaging throughput or delivery benchmark.
4. **RAG:** run separate representative tenant/role retrieval and provider tests with independent quotas; no 100k provider request flood. CI browser verifies grounded local RAG and denied queries. Full RAG ingestion/retrieval latency, evaluation, queue and cost acceptance not covered by this smoke.

## Distributed run (future staging)
Once the owner supplies and authorizes the dedicated stage, establish production-like API replicas, Redis, connection-pool/PostgreSQL topology, object storage, observability and private load generators. Use the operator template as a starting point; the operator splits total configured VUs into execution segments. The scripts use globally unique `exec.vu.idInTest`, not instance-local `__VU`. Load-generator parallelism/resources are **starting estimates**, not measured sizing. Verify operator CRD, storage mount support, generator resource capacity, and monitoring; replace placeholder hostname and attach fixture PVC. Create the ConfigMap from the script only; mount credentials privately. Never publish/apply the template unchanged. Approve costs before large runs.

| Stage | VUs | Hold | Proceed only if |
|---|---:|---|---|
| Smoke | 10 | 30 s | browser/API correctness and isolation |
| Baseline | 100 → 1,000 | 10 min | latency, error, DB pool, CPU and generator headroom |
| Ramp | 10,000 → 25,000 → 50,000 | 15–30 min each | thresholds, no dropped/crashed generators, stable queue/backpressure |
| Target | 100,000 | >=30 min | target sustained, no isolation failure, system+generator telemetry and agreed SLOs |
| Soak | 100,000 | 8 h | agreed cost budget, resource stability, data integrity, session rotation; separate restart/failover exercise |

The template defaults to 1000, not target. For each approved step set VUS, HOLD, stage-specific parallelism/resources after measurement; use new fixture and dedicated synthetic data. HTTP read p95 <350 ms, write p95 <600 ms, unexpected failure rate <0.5%, valid board >99.5%, cross-tenant denial 100%. These are provisional SLOs. Abort immediately if authorization unexpectedly succeeds, session rotation fails, generator/DB pools saturate, unexpected error or cost exceeds agreed limits. Define alert/hard abort thresholds before run. Do not infer real capacity from a small test.

## Required evidence for 100k sign-off
Record exact commit, deployment revision, k6 version/profile, fixture count/tenant mix (no credentials), actual sustained active VUs and connections, observed request rate, p50/p95/p99, status/error breakdown, checks/thresholds, achieved hold duration, generator saturation, app memory/CPU, DB connections/query latency, Redis and queue stats, and separate RAG/WS/combined workload and soak results. Non-overlapping sessions, all assertions and no leaks required. Save sanitized metrics only. Release sign-off remains blocked until target is measured, not merely configured.

## Offline fixture and evidence qualification
Run `(umask 077; node scripts/load/preflight.mjs PRIVATE_FIXTURE.json APPROVAL.json > preflight.json)` before any distributed workload. Both files must be private mode 0600; output is counts, target origin and fixture SHA-256 only. Approval fields: environment=isolated-staging, approvalId, exact HTTPS targetOrigin, targetVus (100/1000/10000/25000/50000/100000), holdMinutes, previousAcceptedVus, profile (http/ws). Verify the prior stage against signed/approved real evidence; the tool cannot authenticate the approval. Short-lived access tokens can expire while a large fixture is prepared; each VU refreshes independently on first use if needed, provided the refresh session remains valid for the approved workload. Preflight decodes JWT claims for structural uniqueness, but does not verify JWT signatures or perform actual login. The actual target must validate the signed tokens. The CI fixture test generates 100,000 fake unsigned synthetic tokens in memory solely to validate the contract, makes zero network calls, and is NOT a concurrent load run. The k6 distributed scripts additionally require PROJECTHUB_PREFLIGHT_ACK=FIXTURE_PREFLIGHT_VERIFIED after successful preflight and explicit stage approval, and PREFLIGHT_FILE pointing at the matching private receipt. The receipt binds the exact fixture hash, origin, profile, VUs and hold; it is not a signed authorization. No redirects permitted. Use separate fresh fixtures for HTTP and WebSocket; plan generator egress IP capacity to meet the normal production IP rate limits, never bypass protections.

After the actual run aggregate trusted private metrics from every generator and service into minute windows, not per-generator summaries or configured VUs. The offline `node scripts/load/acceptance-gate.mjs PRIVATE_EVIDENCE.json` validates 30 contiguous minute windows (target) or 480 (soak), actual minimum VUs and observed authenticated connections where appropriate, board/write SLO, zero isolation/refresh failure and generator health. Schema is in the validator; fill with measured data only. Separate HTTP, WebSocket, and combined target/soak acceptance and independent provenance/telemetry review remain necessary. Structural gate cannot prove the source is genuine.
