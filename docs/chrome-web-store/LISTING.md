# Chrome Web Store listing draft

**Title** ShieldCircle - Web Security Auditor

**Publisher** CollabCircle

**Category** Developer Tools

**Version** 0.2.0

**Short description** Inspect authorized website response headers and browser configuration with local security reports.

**Full description** ShieldCircle helps developers review the browser security configuration of pages they are authorized to inspect. Arm a capture from the toolbar, navigate normally, and review observed response headers, scored configuration checks, and optional aggregate DOM findings. Save local reports, organize them by project and environment, compare configurations against approved baselines, and export sanitized reports.

**Single purpose** User-initiated browser security configuration review. Scores describe observed response coverage and configuration. Use on sites you own or have permission to inspect.

**Permissions and data use** See the [permission rationale](../security/PERMISSIONS.md) and [local data model](../security/PRIVACY_MODEL.md). Website content signals and browsing-derived origins are processed locally for the selected capture. No reports or raw browsing data are transmitted to CollabCircle. The publisher should reconcile dashboard declarations and the public policy with the final shipped build.

**Privacy and support** [ShieldCircle privacy page and support contact](https://shieldcircle.vercel.app/privacy). Verify the public policy includes the shipped extension disclosures before submission.

**Reviewer flow** Load the extension, open an authorized fixture page, click Arm capture, grant the selected site access and navigate again with a GET. Open Side panel, inspect DOM, save, and open Workspace. Use Settings to revoke site access and clear local data.

**Artifacts** Use the verified ZIP from `apps/extension/.output`. The build includes a 128 × 128 PNG icon. Capture a genuine screenshot from the final build using an authorized or synthetic fixture. Review the icon, screenshot requirements and any promotional assets before publishing.

[Publishing guide](https://developer.chrome.com/docs/webstore/publish) · [Image requirements](https://developer.chrome.com/docs/webstore/images) · [Program policies](https://developer.chrome.com/docs/webstore/program-policies)
