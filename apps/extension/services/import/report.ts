import { gradeForScore, HEADER_RULES } from "@shieldcircle/scanner-core";
import type { CaptureSource, ExtensionReport, HeaderFinding, RedirectHop } from "@shieldcircle/contracts";
import { safeOrigin, safePolicyValue } from "../privacy";

const LIMIT = 256 * 1024;
const invalid = () => new Error("Unsupported or malformed ShieldCircle report.");

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
}

function statusCode(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 200 || value > 599 || value === 304) throw invalid();
  return value;
}

function target(value: unknown): string {
  if (typeof value !== "string" || value.length > 2048) throw invalid();
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return safeOrigin(url.href);
  } catch { /* Reject malformed URLs. */ }
  throw invalid();
}

export function importReport(text: string): ExtensionReport {
  if (new TextEncoder().encode(text).byteLength > LIMIT) throw new Error("Report exceeds the 256 KiB import limit.");
  const outer = record(JSON.parse(text) as unknown);
  if (outer.schemaVersion !== undefined && outer.schemaVersion !== 1) throw invalid();
  const data = outer.schemaVersion === 1 ? record(outer.report) : outer;
  if (data.methodologyVersion !== "2.2" || !Array.isArray(data.findings) ||
    data.findings.length !== HEADER_RULES.length || !Array.isArray(data.redirectChain) ||
    data.redirectChain.length > 11 || typeof data.scannedAt !== "string" || data.scannedAt.length > 40 ||
    !Number.isFinite(Date.parse(data.scannedAt))) throw invalid();
  const rawFindings = data.findings.map(record);
  const findings = HEADER_RULES.map(({ evaluate: _evaluate, severity, ...rule }): HeaderFinding => {
    void _evaluate;
    const matching = rawFindings.filter((entry) => entry.id === rule.id);
    if (matching.length !== 1) throw invalid();
    const { status, earned, value } = matching[0];
    if ((status !== "pass" && status !== "warn" && status !== "fail") ||
      typeof earned !== "number" || !Number.isInteger(earned) || earned < 0 || earned > rule.weight ||
      (status === "pass" && earned !== rule.weight) ||
      (value !== null && (typeof value !== "string" || value.length > 4096))) throw invalid();
    return { ...rule, status, earned, value: safePolicyValue(rule.id, value),
      severity: status === "pass" ? "secure" : severity, confidence: "medium",
      summary: "Evaluated status supplied by the imported report.", evidence: [] };
  });
  const code = statusCode(data.statusCode);
  const redirectChain = data.redirectChain.map((item): RedirectHop => {
    const hop = record(item);
    return { url: target(hop.url), statusCode: statusCode(hop.statusCode) };
  });
  const score = findings.reduce((total, finding) => total + finding.earned, 0);
  if (data.score !== score || data.grade !== gradeForScore(score)) throw invalid();
  const scannedAt = new Date(data.scannedAt).toISOString();
  const rawCapture = data.capture !== undefined ? record(data.capture) : undefined;
  const importedSource = rawCapture?.source === "imported" ? rawCapture.originalSource : rawCapture?.source;
  const acceptedSources = ["quick-scan", "live-page-audit", "browser-response", "server-response"];
  const originalSource = typeof importedSource === "string" && acceptedSources.includes(importedSource)
    ? importedSource as Exclude<CaptureSource, "imported"> : undefined;
  return {
    id: crypto.randomUUID(), methodologyVersion: "2.2", requestedUrl: target(data.requestedUrl), finalUrl: target(data.finalUrl),
    statusCode: code, scannedAt, durationMs: 0, findings, redirectChain, score, grade: gradeForScore(score),
    passed: findings.filter((finding) => finding.status === "pass").length, total: findings.length,
    tls: null, observations: [], capture: { source: "imported", originalSource, coverage: "partial", capturedAt: scannedAt, statusCode: code },
  };
}

export async function importReportFile(file: File): Promise<ExtensionReport> {
  if (!file.name.toLowerCase().endsWith(".json") || file.size > LIMIT) throw new Error("Choose a JSON report of at most 256 KiB.");
  return importReport(await file.text());
}
