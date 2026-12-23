import type { CaptureSource, ExtensionReport } from "@shieldcircle/contracts";

export function sourceLabel(source: CaptureSource): string {
  switch (source) {
    case "quick-scan": return "Quick Scan";
    case "live-page-audit":
    case "browser-response": return "Live Page Audit";
    case "server-response": return "Web scan";
    case "imported": return "Imported";
  }
}

export function comparableCapture(before: ExtensionReport, after: ExtensionReport): boolean {
  const source = (report: ExtensionReport) => report.capture.source === "browser-response" ? "live-page-audit" : report.capture.source;
  const a = before.coverage;
  const b = after.coverage;
  return source(before) === source(after) &&
    before.capture.originalSource === after.capture.originalSource &&
    before.capture.coverage === after.capture.coverage &&
    a?.response === b?.response && a?.redirects === b?.redirects && a?.cookies === b?.cookies && a?.dom === b?.dom &&
    Math.floor(before.statusCode / 100) === Math.floor(after.statusCode / 100) &&
    before.routeLabel === after.routeLabel && (!!before.routeLabel || before.finalUrl === after.finalUrl);
}
