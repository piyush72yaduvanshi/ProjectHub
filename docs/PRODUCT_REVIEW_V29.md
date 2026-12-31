# v2.9 — Native online desktop client and release boundaries

The desktop package adds a native Windows/Linux/macOS client on top of the existing authenticated portal. It supports connection setup and remembered origin, native menus, scoped session storage and clearing, blocked cross-origin navigation, confirmed external HTTPS links, trusted downloads, renderer sandbox and restricted local IPC. It intentionally reuses project and role permissions, not cloned dashboard screens or a local authorization layer. See [desktop instructions](../desktop/README.md).

The native matrix builds unsigned platform artifacts and verifies SHA-256 checksums. Desktop security unit tests and isolated native runtime/real Workspace acceptance run in CI; workflow definitions are not evidence of successful runs. Confirm the specific commit's Actions results and artifacts before relying on a build. No public release or update channel is enabled. The patched build-tool dependency overrides must be exercised by native packaging; dependency scanning does not replace independent audit.

## Remaining product work and acceptance gates

Existing web functionality and gaps are documented in [v2.8](PRODUCT_REVIEW_V28.md). The desktop client inherits currently available web modules. It does not convert operator-provided QA evidence into authenticated automated CI ingestion or add third-party integration capabilities. No implementation/acceptance claim is made for these outstanding items:

- Signed automated runner/artifact ingestion, live environment monitoring and branch/release verification.
- Calendar/leave-aware scheduling, live SCM and design-platform sync, external course sync.
- Real bank imports, external billing/payment workflows and jurisdiction-specific statutory invoice requirements; legal/privacy clearance.
- Desktop offline sync, native SSO handoff, notifications in the background, signed installers/notarization, update distribution and native target-machine acceptance.
- Authorized cloud staging configuration; real 100,000 concurrent HTTP/WS and eight-hour soak runs, provider/identity verification, scheduled cleanup execution, backup restore/drills and independent security assessment.
- Live production deployment and signed approval through the existing launch gate.

These are explicit remaining scope items or infrastructure/independent acceptance requirements, not a 100% readiness certification. The isolated CI test profile is synthetic, intentionally much smaller than the 100k target.
