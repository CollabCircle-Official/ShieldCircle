import { describe, expect, it } from "vitest";
import { analyzeCapturedResponse } from "../services/analysis/analyze";
import { domFindings } from "../services/capture/dom";
import { renderExport } from "../services/export/report";
import { importReport } from "../services/import/report";

const url = "https://username:password@example.com/private-path?token=query-secret#private-fragment";
const capturedAt = "2026-12-23T10:30:00.000Z";

function capture() {
  return analyzeCapturedResponse({
    url, capturedAt, statusCode: 200, redirectChain: [{ url, statusCode: 200 }],
    responseHeaders: [
      { name: "Set-Cookie", value: "secret-name=cookie-secret; Secure; HttpOnly" },
      { name: "Content-Security-Policy", value: "script-src 'nonce-nonce-secret' 'strict-dynamic'; frame-ancestors https://example.com/secret-frame" },
      { name: "Referrer-Policy", value: "referrer-secret" },
      { name: "Authorization", value: "Bearer bearer-secret" },
    ],
  }, { source: "browser-response", coverage: "partial", capturedAt });
}

describe("report privacy", () => {
  it("omits raw URLs, header secrets and cookie values from retained data", () => {
    const serialized = JSON.stringify(capture());
    expect(serialized).toContain("https://example.com");
    for (const secret of ["username", "password", "private-path", "query-secret", "private-fragment", "secret-name",
      "cookie-secret", "nonce-secret", "secret-frame", "referrer-secret", "bearer-secret"]) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("makes target anonymization optional while applying mandatory sanitization", () => {
    const report = { ...capture(), requestedUrl: url, finalUrl: url, redirectChain: [{ url, statusCode: 200 }] };
    expect(renderExport(report, "json", false)).toContain("example.com");
    expect(renderExport(report, "json", false)).not.toContain("private-path");
    const anonymized = renderExport(report, "json", true);
    expect(anonymized).not.toContain("example.com");
    expect(importReport(anonymized).capture.source).toBe("imported");
  });

  it("rejects invalid schemas, scores, and oversized files", () => {
    const report = capture();
    expect(() => importReport(JSON.stringify({ schemaVersion: 999, report }))).toThrow();
    expect(() => importReport(JSON.stringify({ ...report, score: 98 }))).toThrow();
    expect(() => importReport(" ".repeat(262_145))).toThrow("256 KiB");
  });

  it("turns DOM counts into reportable observations", () => {
    const findings = domFindings({ mixedContentReferences: 1, insecureFormActions: 2,
      externalScriptsWithoutIntegrity: 0, metaReferrerPolicy: false, sandboxlessFrames: 0 });
    expect(findings.find(({ id }) => id === "dom-forms")).toMatchObject({ status: "review", evidence: expect.stringContaining("2") });
  });
});
