# Testing

Use Node 22.12 or newer. Run the following at the workspace root.

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:e2e:web
npm run test:e2e:extension
npm audit --audit-level=high
npm run zip:extension
npm run verify:extension
```

The extension suite loads the unpacked production build. The capture fixture uses a separate test-only manifest with explicit loopback access. It exercises real Chrome response events, navigation correlation, redirect tracking, document-bound DOM collection, sanitization, local saving and tab closure. The production build is used separately for import, private export preview, Axe and data management. Neither flow exercises Chrome's native optional permission dialog or native toolbar execution.

For a headed acceptance run, load `apps/extension/.output/chrome-mv3` in Chrome using Developer mode. On controlled authorized pages verify the following.

1. Open the toolbar popup and deny site access. Confirm a clear denial and that no reload occurs.
2. Grant only the fixture origin and check Quick Scan completes without navigation. Start Live Page Audit, then navigate using a GET. Validate headers, status and the docked side panel. Repeat with a cached/304 response and with unsupported browser pages.
3. Test same-origin redirects and an ungranted cross-origin redirect. Verify incomplete coverage and absence of a definitive grade when the headers are unavailable.
4. Switch between two armed tabs, close one, interrupt the other, and restart the extension service worker mid-session. Check isolation and bounded session expiry.
5. Inspect DOM, save, compare an approved baseline against changed headers, and verify assignment, retention, privacy preview, and cleanup.
6. Revoke site access in Settings and confirm an existing capture cannot be used after revocation.

In PowerShell set `$env:SHIELDCIRCLE_STORE_SCREENSHOT='true'` before running the extension browser suite. The built workspace produces `apps/extension/.output/store-workspace-1280x800.png` and the built popup produces `apps/extension/.output/store-popup.png`. Both images use synthetic reports. Native browser controls are outside the screenshots.

[Playwright extension testing](https://playwright.dev/docs/chrome-extensions)
