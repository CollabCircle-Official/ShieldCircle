# Shared scanner core

`@shieldcircle/scanner-core` is pure evaluation code. It accepts `Headers`, URLs, sanitized cookies, redirect observations, TLS metadata, and bounded HTML where available. It does not perform network requests or read environment variables.

Shared modules:

- `csp.ts`: CSP parsing and CSP3 semantic analysis.
- `rules.ts`: six weighted header rules.
- `score.ts`: earned points and grade boundaries.
- `observations.ts`: contextual unscored signals.
- `audit.ts`: advanced policy, cookie, transport, and HTML audit.
- `comparison.ts`: methodology-aware report comparison with CSP nonce normalization.
- `expectations.ts`: separate project policy expectations.

The web adapter supplies server-captured data; the extension adapter supplies browser-captured data and explicitly represents missing TLS/body coverage.
