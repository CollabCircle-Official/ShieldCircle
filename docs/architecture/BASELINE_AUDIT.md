# Baseline audit

Date: 2026-12-22 (Asia/Dhaka)

## Repository state

- Baseline commit: `710df34` (`main`, aligned with `origin/main`).
- The checkout initially had LF-indexed files materialized as CRLF. `git diff --ignore-space-at-eol` was empty, so the apparent broad working-tree changes were line-ending-only and not treated as product changes.
- Existing application: a Next.js App Router site with a server-side scanner, Upstash rate limiting, Vitest, Playwright, Vercel configuration, and no extension.

## Existing commands and result

The initial `npm run check` could not start because this checkout had no `node` binary and no `node_modules`; npm stopped at `eslint: not recognized`. No failure was attributed to the original application.

After installing the locked dependencies with npm, the migrated worktree was verified with the equivalent commands listed in `docs/development/TESTING.md`.

## Existing contracts confirmed

- `POST /api/scan` remains the public scan endpoint.
- `GET /api/health` remains the readiness endpoint.
- Methodology version remains `2.2`.
- Six scored controls remain weighted 30/20/15/15/10/10.
- SSRF validation, DNS pinning, redirect validation, TLS inspection, rate limiting, body limits, timeouts, concurrency limits, logs, headers, pages, and Vercel requirements were preserved.

## Node-only modules retained by the web app

- `node:dns/promises`, `node:net`, `node:tls`, `node:crypto`.
- `undici` transport and dispatcher.
- Upstash Redis clients.
- Next.js server APIs.

The shared evaluator contains none of these dependencies.
