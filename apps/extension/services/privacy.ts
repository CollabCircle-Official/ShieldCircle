import type { ExtensionReport } from "@shieldcircle/contracts";

/** Persist only the web origin. Any route label is supplied separately by the user. */
export function safeOrigin(input: string, privateExport = false): string {
  try {
    const url = new URL(input);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "https://redacted.invalid";
    return privateExport ? `${url.protocol}//redacted.invalid` : url.origin;
  } catch {
    return "https://redacted.invalid";
  }
}

export function safePolicyValue(id: string, value: string | null): string | null {
  if (!value) return null;
  if (id === "content-security-policy") {
    const safeToken = /^(?:'none'|'self'|'unsafe-inline'|'unsafe-eval'|'strict-dynamic'|'unsafe-hashes'|\*|https:|http:|data:|blob:)$/i;
    return value.split(/([;,])/).map((segment) => {
      if (segment === ";" || segment === ",") return segment;
      const [directive, ...tokens] = segment.trim().split(/\s+/);
      if (!/^(?:[a-z-]+-src(?:-elem|-attr)?|frame-ancestors|base-uri|sandbox|form-action|upgrade-insecure-requests|require-trusted-types-for|trusted-types|report-to|report-uri)$/i.test(directive)) return "";
      return [directive, ...tokens.map((token) => {
        if (/^'nonce-/i.test(token)) return "'nonce-<redacted>'";
        if (/^'(?:sha(?:256|384|512)-|hash-<redacted>')/i.test(token)) return "'hash-<redacted>'";
        return safeToken.test(token) ? token : "<redacted>";
      })].join(" ");
    }).join("").slice(0, 4096);
  }
  if (id === "strict-transport-security") {
    const age = /(?:^|;)\s*max-age\s*=\s*(\d{1,16})(?:\s*;|\s*$)/i.exec(value)?.[1];
    return age ? `max-age=${age}` : null;
  }
  if (/^(?:deny|sameorigin|nosniff|no-referrer|same-origin|strict-origin|strict-origin-when-cross-origin)$/i.test(value.trim())) return value.trim();
  return null;
}

/** This also runs on reports created with earlier extension builds. */
export function sanitizeReport(report: ExtensionReport, privateExport = false): ExtensionReport {
  return {
    ...report,
    requestedUrl: safeOrigin(report.requestedUrl, privateExport),
    finalUrl: safeOrigin(report.finalUrl, privateExport),
    redirectChain: report.redirectChain.map(({ url, statusCode }) => ({ url: safeOrigin(url, privateExport), statusCode })),
    findings: report.findings.map((finding) => ({
      ...finding,
      value: safePolicyValue(finding.id, finding.value),
      evidence: finding.evidence.filter((item) => !/^(?:Observed value|CSP frame-ancestors|X-Frame-Options|Effective policy):/i.test(item)),
    })),
    observations: report.observations.map((observation) => ({ ...observation, value: null })),
    ...(privateExport ? { routeLabel: undefined, projectId: undefined, environmentId: undefined, release: undefined } : {}),
  };
}
