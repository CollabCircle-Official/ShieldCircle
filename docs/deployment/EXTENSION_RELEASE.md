# Extension release

`npm run zip:extension` creates a WXT Chrome MV3 archive in `apps/extension/.output`. Before a manual release, inspect the archive root for `manifest.json`, confirm icons and permissions, run the extension test suite, review the bundle for secrets and remote executable code, and record the version. No workflow submits to the Chrome Web Store.
