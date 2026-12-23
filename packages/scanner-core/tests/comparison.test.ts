import { describe, expect, it } from "vitest";
import { compareReports } from "../src/comparison";
import type { ScanResult } from "../src/types";

const report = (status: "pass" | "warn", score: number, value: string): ScanResult => ({
  methodologyVersion: "2.2", requestedUrl: "https://example.com/", finalUrl: "https://example.com/", statusCode: 200, scannedAt: "2026-01-01T00:00:00.000Z", durationMs: 1, redirectChain: [], score, grade: score >= 95 ? "A+" : "B", passed: status === "pass" ? 1 : 0, total: 1,
  findings: [{ id: "content-security-policy", header: "content-security-policy", title: "CSP", value, description: "", recommendation: "", attackVector: "", severity: status === "pass" ? "secure" : "high", status, summary: "", weight: 30, earned: status === "pass" ? 30 : 10, standard: "", evidence: [], confidence: "high" }], observations: [], tls: null,
});

describe("report comparison", () => {
  it("does not flag rotating CSP nonces", () => {
    const result = compareReports(report("pass", 100, "script-src 'nonce-old'"), report("pass", 100, "script-src 'nonce-new'"));
    expect(result.classification).toBe("unchanged");
  });
  it("classifies a weakened finding as a confirmed regression", () => {
    const result = compareReports(report("pass", 100, "script-src 'nonce-old'"), report("warn", 80, "script-src 'unsafe-inline'"));
    expect(result.classification).toBe("confirmed-regression");
  });

  it("does not assign a score delta when a control was not observed", () => {
    const before = report("pass", 100, "script-src 'self'");
    const current = { ...before, findings: [] };
    expect(compareReports(before, current)).toMatchObject({ comparable: false, classification: "inconclusive", scoreDelta: null });
  });
});
