# ProjectHub Desktop v2.9

A native, online Electron client for the same ProjectHub server and React portal. It uses the deployed backend, existing authentication, server-side RBAC, tenant/project boundaries and RAG authorization rather than a second data store or simulated UI. It is not a separate offline-first application.

## Run and package

Use Node.js 22 and the committed lockfile on the intended platform:

```sh
cd desktop
npm ci
npm test
npm start
```

Enter your administrator-verified HTTPS server origin (no paths or embedded credentials) and confirm it. Use the portal's ordinary sign-in. Native menus offer home, team/admin/customer entry routes, reload, zoom, change server and clear local data. The latter clears local session data, not server sessions: sign out in the portal to revoke remote access where supported.

Build the appropriate target on its OS:

| Platform | Command | Output |
|---|---|---|
| Windows x64 | `npm run package:windows` | NSIS .exe |
| Linux x64 | `npm run package:linux` | AppImage |
| macOS native runner architecture | `npm run package:mac` | .zip containing the app |
 
Run `node scripts/checksums.cjs` afterward to generate SHA-256 checksums. GitHub Actions creates **unpublished, unsigned CI artifacts** and verifies the artifact path and checksum. A checksum detects corruption; it is not code signing. Signing, macOS notarization, installer testing on target hardware, and a trusted release distribution/update channel must be completed before broad public release.

## Security and compatibility
- The remote portal has no preload/Node bridge, sandbox enabled, context isolation, web security, no webviews or renderer developer tools in packaged builds. Packaged fuses disable Node execution and debugging environment/CLI options and require ASAR. Do not disable Electron's sandbox or bypass TLS warnings.
- Native setup uses a separate, local restricted protocol and narrow main-frame-only IPC. Server changes require confirmation and clear the previous local data. Session partitions are origin-specific. New windows and navigations are origin-restricted. External HTTPS popups require native confirmation before opening the system browser. Non-HTTPS external URLs are rejected; permissions are denied except sanitized clipboard writes from the portal. Downloads must originate from the trusted portal or its blob URL.
- Production hosting should serve the SPA and API on the same trusted TLS origin. Only unpackaged explicit test mode permits an isolated HTTP loopback server. The acceptance job exercises that exception using synthetic test tenants, never production credentials.
- This online client does not implement offline editing/sync, background native notifications, auto-update, external IdP sign-in handoff to desktop sessions, cross-architecture Mac packages or direct native calls/device permissions. For workflows requiring an external OAuth/meeting/payment provider, use the normal browser until verified integration is implemented. Credentials and portal tokens follow the existing server web application's behavior; this is not a claim of a new OS credential vault.
- CI tests cover origin and settings policy, a native Linux sandboxed Electron window, local session clearing, and an actual isolated ProjectHub login and cross-tenant denial. Native installers and signed release operation still require acceptance as applicable.

See [v2.9 review](../docs/PRODUCT_REVIEW_V29.md) and [v2.8 feature review](../docs/PRODUCT_REVIEW_V28.md) for the broader product scope.
