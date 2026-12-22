# Monorepo architecture

ShieldCircle uses npm Workspaces with independent applications and explicit package dependencies.

```text
apps/web                 Existing Next.js website and server scanner
apps/extension           WXT Manifest V3 browser-native auditor
packages/scanner-core    Browser-compatible scoring, CSP, audit, comparison, expectations
packages/contracts       Capture, report, project, baseline, and comparison contracts
packages/ui              Small framework-neutral React presentation primitives
packages/brand           Product identity constants
```

The website owns network acquisition and SSRF defenses. The extension owns browser permissions, response capture, IndexedDB, and local workflows. Neither application imports the other's implementation.

Vercel should continue to use `apps/web` as its Root Directory after an approved cutover. The root lockfile remains authoritative.
