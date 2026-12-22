# Local data model

IndexedDB database: `shieldcircle-local`, schema version 1.

Stores:

- `reports`: sanitized `ExtensionReport` records.
- `projects`: project names and explicitly authorized origins.
- `environments`: environment records reserved for route-specific organization.
- `baselines`: immutable approved report references with revision numbers.
- `comparisons`: stored comparison results.
- `preferences`: one lightweight settings record.

Cookie values, authorization material, URL credentials, query strings, fragments, and CSP nonce values are not retained in reports or exports. The service worker uses session storage only for the currently active capture.
