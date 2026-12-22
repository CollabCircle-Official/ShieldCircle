import type { ExtensionReport } from "@shieldcircle/contracts";

export function sanitizeReport(report: ExtensionReport): ExtensionReport {
  return { ...report, requestedUrl: stripUrl(report.requestedUrl), finalUrl: stripUrl(report.finalUrl), findings: report.findings.map((finding) => ({ ...finding, value: finding.value?.replace(/'nonce-[^']+'/gi, "'nonce-<redacted>'") ?? null })) };
}
function stripUrl(value: string): string { try { const url = new URL(value); url.username = ""; url.password = ""; url.search = ""; url.hash = ""; return url.toString(); } catch { return "[invalid URL]"; } }
export function reportMarkdown(report: ExtensionReport): string { const safe = sanitizeReport(report); return [`# ShieldCircle report`, ``, `- Target: ${safe.finalUrl}`, `- Score: ${safe.score}/100 (${safe.grade})`, `- Methodology: ${safe.methodologyVersion}`, `- Capture: ${safe.capture.source}, ${safe.capture.coverage}`, ``, `## Findings`, ...safe.findings.map((finding) => `- **${finding.title}** — ${finding.status}, ${finding.earned}/${finding.weight} points. ${finding.summary}`), ``, `> ShieldCircle reports observed security-related signals. It does not prove security, exploitability, or compliance.`].join("\n"); }
