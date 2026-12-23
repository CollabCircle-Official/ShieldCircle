# ShieldCircle v0.2.0 release readiness

**Ready for manual release acceptance.**

Website and extension builds pass locally. Chromium fixtures exercise homepage requests, navigation capture, DOM events and IndexedDB migration. The production extension ZIP is validated byte-for-byte against the unpacked build. The [scan experience handoff](SCAN_EXPERIENCE_HANDOFF.md) records the current feature branch and exact verification results.

Release acceptance includes the native Chrome matrix in [Testing](development/TESTING.md), publisher review and the authorized Vercel Preview checks in [Vercel migration](deployment/VERCEL_MIGRATION.md). The [completion checklist](FINAL_COMPLETION_CHECKLIST.md) records the earlier monorepo milestone.

- Unpacked extension: `apps/extension/.output/chrome-mv3`.
- ZIP: `apps/extension/.output/shieldcircleextension-0.2.0-chrome.zip`.
- Genuine workspace screenshot: `apps/extension/.output/store-workspace-1280x800.png`.
- Popup review image: `apps/extension/.output/store-popup.png`.
- Store checklist: [Publishing](chrome-web-store/PUBLISHING_CHECKLIST.md).
