# ShieldCircle v0.2.0 completion checklist

This checklist records the earlier monorepo milestone. See the [scan experience handoff](SCAN_EXPERIENCE_HANDOFF.md) for the latest Quick Scan, browser and migration verification.

Starting branch `feature/shieldcircle-monorepo-extension`, commit `555f538c5ed35247c33dc52c648ebd53137c1c9c`, clean working tree. Node 22.14.0 and npm 10.9.2. Before the clean install the checkout lacked WXT, Chrome types and workspace links.

| Scope | Status | Evidence and remaining work |
| --- | --- | --- |
| Clean workspace install and independent builds | Verified | Root lockfile and `npm ci` validated. |
| Dependency security | Verified | High-severity audit gate passes. Low esbuild and moderate semver advisories remain. |
| Web functionality and scanner compatibility | Verified | 17 unit tests, 8 browser tests and production-mode HTTP smoke. Live Upstash on Preview remains external. |
| Scoring continuity | Verified | Existing v2.2 scoring tests pass. Scoped comparison changes do not alter scoring. Full CSP intersection conformance remains pending. |
| Browser navigation capture and DOM integration | Verified | Controlled Chromium fixture exercised GET capture, redirect and document-scoped DOM, save and tab closure. Native permission dialogs, revocation, cross-origin redirect, cache, interrupted navigation and suspension matrix remains pending. |
| Privacy and migration | Implemented | Redaction regression tests and capture fixture passed. Test of real old IndexedDB profiles and exhaustive arbitrary legacy state is pending. |
| Reports, project/environment assignment, baselines and expectations | Implemented | Chromium confirmed project and environment creation, report assignment, baseline approval and a policy outcome. Full multi-step regression, concurrent write and migration coverage is pending. |
| Retention and deletion | Implemented | Transactional logic is present. Retention, protected-reference and quota edge cases still need dedicated fixtures. |
| Import/export and accessibility | Verified | Scored report import, private export preview, workspace Axe and deletion tested. Supplemental import fidelity and policy interchange remain pending. |
| Native toolbar and side panel | Blocked | Pages were tested via Chromium. Chrome native toolbar, optional permission dialogs, and docked side-panel acceptance require manual interaction. |
| Manifest, package and listing assets | Verified | Package validation and 1280×800 workspace screenshot generated. Publisher review and external submission remain pending. |
| Vercel Preview and live distributed quota | Blocked | Requires access to the Vercel project and Preview-scoped Redis credentials. |
| Production cutover, publication and purchase | Not applicable | Outside the authorized external actions for this change. |
| DNS/email, scheduled infrastructure, accounts and billing | Not applicable | Future scope. |

See [Implementation report](IMPLEMENTATION_REPORT.md) and [Release readiness](RELEASE_READINESS.md).
