# Extension permissions

| Permission | Use |
| --- | --- |
| activeTab | Access the toolbar-selected tab context when the user invokes the extension. |
| scripting | Run the aggregate DOM check on the captured document ID. |
| storage | Keep expiring capture state in extension session storage. |
| sidePanel | Open the browser-native details panel from the toolbar. |
| webRequest | Observe permitted main-document response headers. |
| webNavigation | Verify the committed main-frame document and invalidate stale reports after navigation or SPA history updates. |
| Optional HTTP(S) host access | Request only the selected scheme and host at capture time. Chrome match patterns apply across ports for that host. Previously granted access is listed and can be revoked in Settings. |

The manifest contains no always-granted host permissions. Quick Scan uses optional access for one credential-free homepage GET and stops at redirects. Live Page Audit waits for a user-directed GET navigation and does not reload a tab. A redirect outside granted host scope is reported as incomplete. Chrome may omit cached response details or some response headers.

[Chrome webRequest](https://developer.chrome.com/docs/extensions/reference/api/webRequest) · [Chrome webNavigation](https://developer.chrome.com/docs/extensions/reference/api/webNavigation) · [Chrome activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)
