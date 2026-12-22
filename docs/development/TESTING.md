# Testing

Supported runtime: Node.js 22.12 or newer.

Commands:

```bash
npm run lint
npm run typecheck
npm run test:core
npm run test:web
npm run test:extension
npm run build:web
npm run build:extension
npm run check
```

Verified on 2026-12-22 in this workspace:

- lint: passed.
- typecheck: passed for web, extension, and scanner-core.
- scanner-core: 5 files, 26 tests passed.
- web: 3 files, 17 tests passed.
- extension: 1 file, 2 tests passed.
- web production build: passed.
- extension production build: passed.
- Chrome toolbar/side-panel browser automation: not run; a Chrome desktop session and a controlled fixture page are still required.
- Web Playwright suite: not rerun after migration in this environment.
