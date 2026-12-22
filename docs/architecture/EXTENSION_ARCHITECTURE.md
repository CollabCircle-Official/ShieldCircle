# Extension architecture

The extension is WXT + React + Manifest V3.

- `background.ts`: lifecycle-safe service worker; synchronously registers webRequest, tab, install, and message listeners.
- `popup`: compact user-initiated capture control.
- `sidepanel`: detailed local report view, DOM inspection, save, JSON, and Markdown export.
- `workspace`: saved reports, projects, baselines, and comparisons.
- `options`: retention and privacy preferences.
- `services/capture`: browser response and aggregate DOM capture.
- `services/analysis`: sanitized adapter into the shared core.
- `services/storage`: typed IndexedDB repository.
- `services/messaging`: narrow message protocol with payload validation.

Capture is armed only after a user action and optional origin permission approval. It observes `main_frame` responses, never modifies traffic, never sends target data to the public API, and drops sessions on tab navigation or closure.
