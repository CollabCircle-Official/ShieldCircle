# Extension permissions

- `activeTab`: temporary access associated with the user action.
- `scripting`: user-initiated aggregate DOM inspection.
- `storage`: lightweight extension state.
- `sidePanel`: detailed report workspace.
- `webRequest`: observe response headers; no blocking permission is requested.
- Optional `http://*/*` and `https://*/*`: requested for the selected origin only when the user starts capture.

The extension does not request history, bookmarks, cookies, clipboard, debugger, or webRequest blocking permissions.
