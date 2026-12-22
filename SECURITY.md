# Security policy

## Reporting a vulnerability

Do not disclose suspected vulnerabilities in a public issue. Contact CollabCircle through the official website linked by the application and include the affected component, reproduction steps, impact, and a safe proof of concept.

Do not access data that is not yours, degrade service, or test third-party targets through the public scanner. We will coordinate remediation and disclosure for valid reports.

## Scope

This process covers ShieldCircle itself, including the website, shared packages, and Chrome extension. Findings about scanned websites must be reported to their respective owners. Security fixes target the latest `main` branch.

The extension is intentionally local-first. Reports must not contain cookie values, credentials, authorization headers, page text, or unredacted CSP nonces. The extension must not be published or granted broader host access without review of `docs/security/PERMISSIONS.md`.
