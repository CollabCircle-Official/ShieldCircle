import type { ExtensionReport } from "@shieldcircle/contracts";
import { sanitizeReport } from "../privacy";

export function reportMarkdown(report: ExtensionReport): string {
  return [
    "# ShieldCircle report", "", `- Target: ${report.finalUrl}`, `- Score: ${report.score}/100 (${report.grade})`,
    `- Methodology: ${report.methodologyVersion}`, `- Capture: ${report.capture.source}, ${report.capture.coverage}`,
    ...Object.entries(report.coverage ?? {}).map(([area, status]) => `- ${area}: ${status}`),
    "", "## Scored controls",
    ...report.findings.map((finding) => `- ${finding.title} — ${finding.status}, ${finding.earned}/${finding.weight} points. ${finding.summary}`),
    "", "## Supplemental audit",
    ...(report.audit ?? []).map((finding) => `- ${finding.title} — ${finding.status}. ${finding.evidence} ${finding.recommendation}`),
  ].join("\n");
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function renderExport(report: ExtensionReport, format: "json" | "markdown" | "text" | "html", privateExport: boolean): string {
  const safe = sanitizeReport(report, privateExport);
  if (format === "json") return JSON.stringify({ schemaVersion: 1, productVersion: "0.2.0", report: safe }, null, 2);
  const text = reportMarkdown(safe);
  if (format === "html") return `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'"><title>ShieldCircle printable report</title><main><pre>${escapeHtml(text)}</pre></main></html>`;
  return text;
}
