# ShieldCircle implementation report

## Executive summary

ShieldCircle is now an npm-workspaces monorepo containing the existing Next.js website, a shared browser-compatible scanner core, and a genuine local-first WXT Manifest V3 Chrome extension. The website remains the server-side scanner; the extension captures authorized browser responses locally and evaluates them with the same methodology.

## Architecture and repository structure

```text
apps/web/                 Next.js website, API, Node transport, Vercel config
apps/extension/           WXT MV3 popup, side panel, options, workspace, worker
packages/scanner-core/    CSP, rules, score, audit, observations, comparisons
packages/contracts/       Capture/report/project/baseline contracts
packages/ui/              Shared React status and score primitives
packages/brand/           Shared identity constants
docs/                     Architecture, development, security, release plans
```

## Website migration

The website was moved without duplicating it. Routes, API contracts, methodology 2.2 scoring, SSRF protections, TLS inspection, rate limits, security headers, privacy pages, assets, and deployment configuration remain under `apps/web`.

## Extension features

Implemented: explicit capture sessions, optional origin permission request, top-level response-header capture, redirect tracking, local core analysis, aggregate DOM inspection, CSP-aware scoring, sanitized IndexedDB reports, history deletion, projects, baseline creation, report comparison, settings, JSON/Markdown exports, popup, side panel, and workspace.

## Security and privacy

The extension never sends captured observations to the public API. Cookie values and CSP nonce values are redacted before report retention. Message payloads are type-checked. Service-worker listeners are registered synchronously. No production deployment or Chrome Web Store publication occurred.

## Testing and builds

Verified: lint; all workspace typechecks; scanner-core 26 tests; web 17 tests; extension 2 tests; web production build; extension production build; web Playwright 8 tests across Chromium and mobile; extension ZIP root validation. `npm audit --audit-level=high` passes with no high/critical findings; two low/moderate development-tool advisories remain in transitive `esbuild`/`semver` and are documented rather than force-upgraded.

## Development commands

```bash
npm install
npm run dev:web
npm run dev:extension
npm run check
npm run zip:extension
```

## Deployment and publication

Vercel cutover requires an approved Root Directory change to `apps/web`; see `docs/deployment/VERCEL_MIGRATION.md` and `ROLLBACK_PLAN.md`. Extension publication requires manual review and upload; see `docs/chrome-web-store/`.

## Known limitations

- Browser webRequest capture does not provide the web app's server-side TLS certificate metadata.
- Response capture is limited to observable top-level navigations and browser permissions.
- DOM inspection returns aggregate signals, not complete HTML or runtime behavior.
- Chrome toolbar/side-panel E2E still requires a real Chrome automation session and controlled fixture pages.
- Custom policy expectation storage/UI is represented in the shared engine but needs a richer project editor before store release.

## Acceptance status

The monorepo, shared core, website migration, extension foundation, browser-native capture, local reports, projects, baselines, comparison, exports, CI preparation, and documentation are implemented. Production cutover, Chrome publication, and browser-native E2E remain intentionally manual and unperformed.
