# ShieldCircle v0.2.0 release readiness

**Not ready for production promotion or Chrome Web Store submission.**

Website and extension builds pass locally. The Chromium fixture exercises real capture and DOM events with test-only loopback permission. The production extension ZIP is validated byte-for-byte against the unpacked build.

Before promoting, complete the native Chrome matrix in [Testing](development/TESTING.md), the remaining in-scope workflow and legacy-profile checks in the [completion checklist](FINAL_COMPLETION_CHECKLIST.md), and the authorized Vercel Preview checks in [Vercel migration](deployment/VERCEL_MIGRATION.md). The live website and Chrome listing were not modified.

- Unpacked extension: `apps/extension/.output/chrome-mv3`.
- ZIP: `apps/extension/.output/shieldcircleextension-0.2.0-chrome.zip`.
- Genuine workspace screenshot: `apps/extension/.output/store-workspace-1280x800.png`.
- Store checklist: [Publishing](chrome-web-store/PUBLISHING_CHECKLIST.md).
