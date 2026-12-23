# Threat model

The website protects a public server-side fetch boundary against SSRF, DNS rebinding, private-address access, redirect abuse, oversized bodies, timeouts, concurrency exhaustion, and rate-limit bypass.

The extension has a separate trust boundary. It only captures after an explicit user action and origin permission request, filters to top-level document responses, validates internal messages, treats page-derived values as untrusted, stores sanitized reports locally, and never forwards internal/authenticated observations to the public API.
