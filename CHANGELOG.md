# Changelog

## Unreleased

- Made a credential-free homepage Quick Scan the default browser workflow and retained document-based Live Page Audit for user-directed navigations.
- Redesigned the extension popup and report views, updated shield icons, and added scan provenance and workspace source filters.
- Added tests for request boundaries, authorization continuation, cancellation, timeout, and Chromium popup accessibility.

- Capture waits for a user-directed GET navigation and binds optional DOM inspection to the observed main document.
- Local reports and exports use origin-only target identifiers. Older local data is migrated to the updated format.
- Added local project and environment editing, baseline revisions and approval, report retention, comparisons, expectation editing, and bounded JSON import.
- Added Chromium extension tests and ZIP validation in CI.

- Migrated the website into an npm-workspaces monorepo under `apps/web`.
- Added `@shieldcircle/scanner-core`, shared contracts, brand, and UI packages.
- Added a local-first WXT Manifest V3 extension with explicit browser capture, IndexedDB reports, baselines, comparisons, and sanitized exports.
- Added architecture, security, deployment, and Chrome Web Store preparation documentation.

- Hardened production DNS-pinned scanner connections for IPv4/IPv6 runtime differences.
- Updated dependencies to patched versions and pinned release inputs.
- Added methodology 2.2 scoring corrections for HTTP HSTS and wildcard frame ancestors.
- Added underlying network error-cause logging and regression coverage.
- Added analyzer 2.1 with DNS-pinned requests and supplemental observations.
- Added strict application security headers and per-request CSP nonces.
- Added distributed rate limits, health checks, privacy-safe logs, and request IDs.
- Added methodology, FAQ, privacy, terms, CI, end-to-end tests, and dependency automation.

## 0.1.0

- Initial ShieldCircle scanner and responsive report interface.
