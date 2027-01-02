# v3.0 engineering increment — evidence, planning and finance

This release extends the existing project workspace. It does not certify the public launch.

## Signed QA runner and design bridge
Both opt-in receivers are disabled by default. Configure the respective JSON arrays through a private secret store, never commit credentials:
- `PROJECTHUB_QA_RUNNERS_JSON`: each entry contains hookId, companyId, projectId, actorId, environmentId, secret.
- `PROJECTHUB_DESIGN_HOOKS_JSON`: each entry contains hookId, companyId, projectId, actorId, fileKey, secret. This is a **provider-neutral bridge**, not a native Figma API client.

Use a unique cryptographically random hook ID (24–64 URL-safe characters) and different 32-byte random secrets encoded as lowercase hex for each hook and integration. Configure a dedicated active least-privilege actor assigned to the target project, with corresponding manage/read permissions. The QA environment must be active. Changing/revoking the actor or its permission disables ingestion; rotate secrets by updating trusted runners and deployment secret store. The endpoint authenticates the exact JSON bytes using HMAC-SHA256 with the decoded key, timestamp in Unix seconds, and signature over timestamp + "." + body. Requests older/newer than five minutes fail. Use HTTPS only and synchronized clocks.

From a **trusted** CI job or authenticated provider bridge, persist the normalized JSON file and stable UUID requestId before submitting. Retrying with the same request ID and logical content is safe. Never let untrusted PR jobs access secret values, or submit arbitrary data from forks. Set `PROJECTHUB_EVIDENCE_URL` (the full HTTPS URL ending in `/api/v1/webhooks/qa-runner/<hookId>` or `/api/v1/webhooks/design/<hookId>`) and `PROJECTHUB_EVIDENCE_SECRET` through the runner's secret store and run:

```sh
node scripts/qa/send-signed-evidence.mjs normalized-report.json
```

QA JSON fields: requestId, environmentId, suite, commitSha (40 lowercase hex), startedAt, finishedAt (ISO timestamps), passed, failed, skipped (integer counts); optional coveredLines and totalLines (both or neither). Only summaries are accepted, not arbitrary files or raw logs. The server calculates the result, marks source SIGNED_RUNNER or MANUAL and audits new records. The RAG evidence marker retains provenance; signing authenticates sender, not independent attestation that tests really ran.

Design JSON fields: requestId, fileKey (exact configured provider key), revision (opaque safe identifier), changedAt (ISO timestamp within 30 days). The bridge records a notification without copying design contents, download URLs, or approving a design. Authorized design library users see revision history. The source provider connector must verify provider-origin events before signing; a live third-party provider and a release branch have not been authenticated here. Existing GitHub signed pull-request and workflow status integration remains supported. Native Figma provider authentication, signed artifact verification and provider-side setup remain acceptance gates.

## Calendar forecast
Under sprint Capacity planning, choose weekdays, local start/end time and fixed UTC offset. The read-only forecast subtracts unioned overlapping busy intervals for active project members, accounting for owned meetings and accepted invitations, clipping within the sprint's start/end. It cannot exceed 93 days or 5,000 matching calendar records. No event content is returned. It is separate from approved capacity and does not mutate assignments, authorize leave or implement DST or automatic optimization. Unestimated work is counted as unknown, not assigned a misleading duration.

## Statement reconciliation
Finance users can upload a normalized JSON array (1–100 rows). Each row has statementReference, ledgerReference, kind (PAYMENT or REFUND), currency (INR/USD/EUR/GBP), amount (positive decimal string, <=2 fraction digits) and bookedDate (YYYY-MM-DD). The exact same direction, currency, reference and amount must match a single tenant/project-scoped ledger entry, and the statement date must be 0–7 UTC dates after the ledger effective date. Preview is read-only. Apply revalidates all rows transactionally, accepts exact replay, and rejects a batch containing any unmatched/conflicting row. Each new match leaves an audit record. Bank references are unique within the company, and this workflow never initiates a transfer. The seven-day window is an engineering default, not a bank-specific settlement policy. Direct bank feeds, format adapters, unmatched exception resolution and independent accounting validation remain open.

## Launch acceptance — fail closed
The previous desktop online client is retained. Offline tenant-data replication, replay/conflict resolution and signed automatic updates are not certified or enabled; they need a dedicated design and signed release infrastructure. The existing staging load harness, soak preflight, provider verification and release approval gates remain in place. Run real 100k and eight-hour testing only in an authorized isolated staging deployment with distributed generators. Neither isolated CI, mock providers, unsigned package artifacts nor this engineering increment establish production readiness. Independent security review, live AI and identity verification, production rollout, backup/drill evidence and sign-off are required before public launch.

Test coverage added: signature rejection, replay, wrong scope, actor revocation, unauthorized design reads, exact decimal matching, all-or-nothing application, overlapping busy intervals, and isolated end-to-end API/browser scenarios. Check the actual GitHub Actions results for the exact commit.
