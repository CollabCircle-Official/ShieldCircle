# Extension development

```bash
npm install
npm run dev:extension
npm run build:extension
npm run zip:extension
```

Load `.output/chrome-mv3` from `apps/extension` using `chrome://extensions` → Developer mode → Load unpacked. The extension requests the current origin only when the user starts a capture. It is intentionally not published or deployed by repository automation.
