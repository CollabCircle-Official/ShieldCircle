import { auditResponse, collectObservations, evaluateHeaders } from "@shieldcircle/scanner-core";
import type { ExtensionReport, CaptureContext } from "@shieldcircle/contracts";
import { sanitizeReport } from "../privacy";

export interface CapturedHeaders { url: string; statusCode: number; responseHeaders: chrome.webRequest.HttpHeader[]; redirectChain: { url: string; statusCode: number }[]; capturedAt: string; }

function cleanCookie(value: string): string {
  const [pair, ...attrs] = value.split(";");
  return `${pair.split("=", 1)[0]}=<redacted>;${attrs.join(";")}`;
}

function toHeaders(captured: CapturedHeaders): { headers: Headers; cookies: string[] } {
  const headers = new Headers();
  const cookies: string[] = [];
  for (const item of captured.responseHeaders) {
    if (!item.name) continue;
    const name = item.name.toLowerCase();
    const value = item.value ?? "";
    if (name === "set-cookie") { cookies.push(cleanCookie(value)); continue; }
    if (["authorization", "cookie", "proxy-authorization"].includes(name)) continue;
    if (["content-security-policy", "content-security-policy-report-only"].includes(name) && headers.has(name)) headers.set(name, `${headers.get(name)}, ${value}`);
    else if (!headers.has(name)) headers.set(name, value);
  }
  return { headers, cookies };
}

export function analyzeCapturedResponse(captured: CapturedHeaders, capture: CaptureContext): ExtensionReport {
  const url = new URL(captured.url);
  const { headers, cookies } = toHeaders(captured);
  const assessment = evaluateHeaders(headers, { url });
  const tls = null;
  const observations = collectObservations(headers, url, cookies, tls);
  const findings = assessment.findings.map((finding) => ({ ...finding, value: finding.id === "content-security-policy" ? finding.value?.replace(/'nonce-[^']+'/gi, "'nonce-<redacted>'") ?? null : finding.value }));
  return sanitizeReport({
    id: crypto.randomUUID(), methodologyVersion: "2.2", requestedUrl: captured.redirectChain[0]?.url ?? captured.url,
    finalUrl: captured.url, statusCode: captured.statusCode, scannedAt: captured.capturedAt, durationMs: 0,
    redirectChain: captured.redirectChain, findings, score: assessment.score, grade: assessment.grade,
    passed: findings.filter((item) => item.status === "pass").length, total: findings.length, tls, observations,
    audit: auditResponse(headers, url, cookies, captured.redirectChain, tls, null), capture,
    coverage: { response: "observed", redirects: "observed", cookies: "observed", dom: "not-inspected", runtimeCsp: "not-inspected", tls: "unavailable" },
  });
}
