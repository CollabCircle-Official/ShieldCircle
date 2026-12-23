# ShieldCircle scan experience handoff

Baseline: `c13e132` on `Scan-Experience-&-Complete-UI/UX-Overhaul`. The working tree was clean when this implementation started. The branch already contained the monorepo, the release-hardening work and the Vercel install fix.

This release candidate adds a direct homepage scan alongside the existing navigation audit and updates the extension's report surfaces. Its release verdict is **Ready for manual release acceptance**, subject to the native Chrome and external checks below.

## Scan modes

**Scan Website** starts Quick Scan. The popup derives the site origin and requests optional site access from the user's click. It gives the worker a short-lived intent tied to that origin, mode and tab. The worker validates against Chrome's current tab data. An exact matching permission event can resume the operation even when the popup has closed. The popup reports actual state and restores it when reopened. Quick Scan allows three concurrent requests in total, one per tab and 15 seconds per request. Cancelling interrupts the fetch. A worker restart turns an interrupted request into a retryable failure.

Quick Scan uses one credential-free, no-referrer GET to the origin root. It leaves the user's tab intact and sends no report or target to the ShieldCircle web API. It stops at redirects and HTTP errors and does not assign a grade where usable response metadata is unavailable. It cancels the unused body and bounds retained header input. DNS is resolved by Chrome. The hostname and port checks do not provide the public website scanner's DNS pinning or a guarantee against private DNS resolution.

**Live Page Audit** waits for a navigation intentionally initiated by the user. It observes authorized top-level response metadata and redirects through the existing browser APIs. It can add document-bound aggregate DOM findings, subject to the existing sample cap. It does not reload, replay requests, or reconstruct headers from a page loaded before observation. Local and non-default-port development sites use this mode. Restricted contexts, inline browser PDFs and unobservable cache responses can limit coverage. Both modes use the same start message, and the worker rejects another scan while that tab already has one in progress.

## Reports and design

The compact popup uses the ShieldCircle dark palette, new shield raster assets and a grade ring with pass, warning and failure counts. Sidebar, history/workspace and settings entrypoints share the design tokens. Detailed reports show source, timestamp, HTTP status, scope, coverage and expandable evidence. Workspace has real local counts, source filtering and the existing assignments, policies, comparisons and baseline workflows.

Methodology 2.2 remains authoritative. Both modes use the same evaluator. Quick Scan records cookie, TLS and DOM limitations, and explicitly marks redirects not inspected when graded. New browser reports identify their mode. Legacy browser-response reports remain readable as Live Page Audit. Imported reports retain an allowlisted original source while continuing to be labeled imported. Comparisons require compatible mode, response class, route and coverage. No IndexedDB version change is needed for additive report fields. Existing import behavior discards unsupported supplemental narrative rather than trusting arbitrary fields.

Settings exposes history retention, baseline-aware history clearing and full local data deletion. History clearing reuses the transaction that protects baseline references and removes dependent comparisons atomically.

## Repository map

| Area | Files |
| --- | --- |
| Scan validation, request and state | `apps/extension/services/scan/`, `apps/extension/entrypoints/background.ts`, `apps/extension/services/messaging/protocol.ts` |
| Shared evaluation and provenance | `apps/extension/services/analysis/analyze.ts`, `apps/extension/services/import/report.ts`, `packages/contracts/src/index.ts` |
| Extension surfaces and assets | `apps/extension/entrypoints/{popup,sidepanel,workspace,options}/`, `apps/extension/assets/scan.css`, `apps/extension/components/scan-score.tsx`, `scripts/build-extension-icons.ps1` |
| Regression coverage | `apps/extension/tests/{quick,coordinator}.test.ts`, `apps/extension/tests/e2e/{quick,workspace,storage}.spec.ts` |

There are no new dependencies or lockfile changes. Report provenance fields are additive, and the existing IndexedDB v1-to-v2 migration continues to sanitize old records.

## Permissions and diagnostics

The shipped manifest has optional HTTP/HTTPS host permissions and zero required all-sites host grants. It registers live browser event listeners synchronously for service-worker wakeup. A fresh Chromium run inspected the untouched production manifest, confirmed zero granted hosts, and reported no manifest warnings, manifest errors or runtime errors in that profile. The reported Chrome diagnostic did not reproduce in this configuration. This result does not prove that all Chrome variants suppress that diagnostic. Keep the native install, permission dialog and diagnostics checks in the manual matrix.

## Run locally on Windows

1. From the root run `npm ci` and `npm run build:extension`.
2. Open `chrome://extensions` and turn on Developer mode. If the same unpacked folder is already loaded, use **Reload** on its card to preserve local data. Otherwise select **Load unpacked** and choose `apps/extension/.output/chrome-mv3`.
3. Pin ShieldCircle and open a website you are authorized to review. Click **Scan Website** and approve optional access if prompted. Open the popup again if Chrome closes it during the prompt.
4. View the report or use **Live Page Audit** and then deliberately navigate. Open the report panel to inspect the captured document's DOM or save the report. Browse saved data under **History** or **Workspace**.
5. Run `npm run zip:extension` and `npm run verify:extension` to regenerate and validate the distribution ZIP.

## Verification and remaining coverage

| Area | Evidence |
| --- | --- |
| Quick Scan network behavior | Unit tests and Chromium fixture cover origin-only GET, omitted credentials, unchanged tab, one outgoing request, no redirect follow, cancellation and timeout. |
| Permission coordination | Unit tests cover matching vs unrelated grants, denied intent, restored pending operation, worker interruption and revocation. Chromium fixture uses an isolated test grant. |
| Live capture | Chromium fixture covers response/redirect observation, duplicate start, tab isolation, document-bound DOM and saved evidence. |
| UI and privacy | Chromium covers popup and workspace Axe checks, sanitized import/preview, assignment, baseline approval, policy result and deletion. |
| Local storage | A version 1 IndexedDB fixture migrates to version 2, redacts legacy URLs, exercises concurrent imports under retention and verifies that history clearing keeps the baseline's report. |
| Shared scoring and web | Existing six-control and website tests run without a scoring version or web transport change. |
| Native Chrome and external release | Real toolbar pinning, permission dialog dismissal and approval, docked panel and browser restart remain manual. Vercel Preview with live Upstash, publisher review and store submission require external access. Cache/BFCache, private browsing profiles and OS-specific network errors have partial or manual coverage. |

| Command | Result |
| --- | --- |
| `npm ci` | Passed. npm reported a Windows cleanup warning and completed the install. |
| `npm run check` | Passed root lint, workspace type checks, 68 unit tests (27 core, 17 web, 24 extension) and both production builds. Final `npm run lint`, `npm run typecheck` and `git diff --check` passed again. |
| `npm run test:e2e:web` | 8 passed across desktop and mobile Chromium profiles. |
| `$env:SHIELDCIRCLE_STORE_SCREENSHOT='true'; npm run test:e2e --workspace @shieldcircle/extension` | 4 passed against the build used for the ZIP. Popup and workspace reported zero serious or critical Axe findings. |
| `npm run zip:extension` and `npm run verify:extension` | Passed. 21 archive entries matched the unpacked build byte-for-byte. |
| `npm audit --audit-level=high` | Passed the high-severity gate. One low advisory in `esbuild@0.27.7` (extension development tooling) and one moderate advisory in `semver@6.3.1` (lint tooling) remain in the existing dependency tree. `npm explain` confirmed both paths. Their versions and the lockfile are unchanged in this release candidate. |

The production web build also ran with the local rate limiter explicitly enabled for the test. The homepage, FAQ, methodology, privacy, terms, robots, sitemap and health endpoints returned 200. The homepage provided a nonce-based CSP, a missing route returned 404, and the scan endpoint rejected a loopback target with 400. These local results leave live distributed rate limiting for Vercel Preview acceptance.

## Artifacts

| Artifact | Location |
| --- | --- |
| Unpacked Chrome extension | `apps/extension/.output/chrome-mv3` |
| Chrome Web Store ZIP | `apps/extension/.output/shieldcircleextension-0.2.0-chrome.zip` |
| Workspace screenshot, 1280 × 800 | `apps/extension/.output/store-workspace-1280x800.png` |
| Popup screenshot for design review | `apps/extension/.output/store-popup.png` |

The ZIP is 166,108 bytes. Its SHA-256 is `5A18BE3AB739F8ADD11522985F04A568B099D1ABB1976C0BDC02BF90F311F1DD`.

See [Testing](development/TESTING.md) for the inherited manual matrix and [Chrome listing](chrome-web-store/LISTING.md) for publication material. The ZIP and screenshots are local build outputs. Production and Store publication require their own authorization.

[Chrome optional permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions) · [Extension network requests](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests) · [Chrome request observers](https://developer.chrome.com/docs/extensions/reference/api/webRequest)
