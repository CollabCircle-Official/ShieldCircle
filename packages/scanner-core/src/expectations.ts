import type { HeaderFinding, ScanResult } from "./types";

export interface PolicyExpectation { id: string; title: string; ruleId: string; requirement: "must-pass" | "minimum-earned-ratio" | "minimum-hsts-seconds"; minimumEarnedRatio?: number; minimumHstsSeconds?: number; enabled: boolean; }
export interface ExpectationResult { id: string; title: string; status: "pass" | "fail" | "inconclusive" | "disabled" | "not-applicable"; evidence: string; }

/** Project expectations are separate from the global weighted score. */
export function evaluateExpectations(report: ScanResult, expectations: PolicyExpectation[]): ExpectationResult[] {
  const findings = new Map<string, HeaderFinding>(report.findings.map((finding) => [finding.id, finding]));
  return expectations.map((expectation) => {
    if (!expectation.enabled) return { id: expectation.id, title: expectation.title, status: "disabled", evidence: "This expectation is disabled." };
    const finding = findings.get(expectation.ruleId);
    if (!finding) return { id: expectation.id, title: expectation.title, status: "inconclusive", evidence: "The requested rule was not captured in this report." };
    if (expectation.requirement === "must-pass") return { id: expectation.id, title: expectation.title, status: finding.status === "pass" ? "pass" : "fail", evidence: `${finding.title} is ${finding.status}.` };
    if (expectation.requirement === "minimum-hsts-seconds") {
      if (!report.finalUrl.startsWith("https:")) return { id: expectation.id, title: expectation.title, status: "not-applicable", evidence: "HSTS requires an HTTPS response." };
      const seconds = Number(/(?:^|;)\s*max-age\s*=\s*(\d{1,16})(?:\s*;|\s*$)/i.exec(finding.value ?? "")?.[1] ?? 0);
      return { id: expectation.id, title: expectation.title, status: seconds >= (expectation.minimumHstsSeconds ?? 31_536_000) ? "pass" : "fail", evidence: `Observed HSTS max-age: ${seconds} seconds.` };
    }
    const ratio = finding.weight ? finding.earned / finding.weight : 0;
    return { id: expectation.id, title: expectation.title, status: ratio >= (expectation.minimumEarnedRatio ?? 1) ? "pass" : "fail", evidence: `${finding.title} earned ${Math.round(ratio * 100)}% of its available points.` };
  });
}
