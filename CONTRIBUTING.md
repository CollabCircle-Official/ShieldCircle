# Contributing

1. Create a focused branch and never commit `.env` files or scan data.
2. Run `npm install` and `npm run check` before opening a pull request.
3. Run `npm run test:e2e:web` for website interface changes and load the extension build in Chrome for extension UI changes.
4. Add tests for scoring, parsing, and network-boundary changes.
5. Document methodology changes in the README and changelog because they can change grades.

Report vulnerabilities through `SECURITY.md`, not a public issue.

The website lives in `apps/web`; reusable evaluation code belongs in `packages/scanner-core`; browser permissions and capture code belong in `apps/extension`. Do not add server-only dependencies to shared packages.
