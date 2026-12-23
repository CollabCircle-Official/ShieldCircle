# ShieldCircle data handling

The public website scans a submitted public URL server-side and logs a hashed target identifier. The local Chrome extension sends no captured site data to ShieldCircle servers and uses no sync storage.

## Browser capture

Quick Scan makes one credential-free GET to the selected site's origin root after site access is granted. It omits the referrer, bypasses browser cache and stops at redirects. The worker evaluates bounded response header metadata and discards the response body. Its expiring session records the site origin, progress and a sanitized result. Live Page Audit uses the observation flow below.

The worker observes top-level HTTP(S) GET navigations in an armed tab. Raw browser event headers are transient. Only headers relevant to evaluation enter the adapter. Reports store origins in place of URLs, with paths, query strings, fragments and credentials omitted. CSP nonce and hash material and arbitrary source values are redacted from retained policy evidence. Cookie attribute analysis is aggregate. The worker persists a sanitized report and minimal session identifiers in Chrome session storage for an expiring capture. Site access can be revoked in Settings.

The aggregate DOM check runs in the captured main document. It reads selected element attributes and reports counts. It does not read form input values or send document contents to the extension. The report distinguishes DOM, response headers, redirect, cookie, runtime CSP and TLS coverage.

## Local history and exports

IndexedDB v2 migrates earlier reports to origin-only URLs, drops old observation values, redacts known policy fields and normalizes legacy project scopes and comparison values. The worker removes old raw capture sessions. IndexedDB transactions apply the global report retention limit and keep reports referenced by baseline history. The limit can be exceeded by protected reports.

Exports always omit sensitive URLs and applicable header values. Private export additionally substitutes the hostname and removes report assignment fields. Project names, aliases, retention settings and notes are local user-entered data. Keep sensitive identifiers out of aliases and notes. JSON import validates and reconstructs the six scored controls from a bounded report file. Imported scored assessments are attributed to the file. Supplemental narratives and assignment metadata are discarded during import.

Deletion removes logical records and is not a forensic-erasure guarantee.
