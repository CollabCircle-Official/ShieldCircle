import type { HeaderFinding, ScanResult } from "./types";

export interface PolicyExpectation { id: string; title: string; ruleId: string; requirement: "must-pass" | "minimum-earned-ratio"; minimumEarnedRatio?: number; enabled: boolean; }
export interface ExpectationResult { id: string; title: string; status: "pass" | "fail" | "inconclusive"; evidence: string; }

/** Project expectations are separate from the global weighted score. */
export function evaluateExpectations(report: ScanResult, expectations: PolicyExpectation[]): ExpectationResult[] {
  const findings = new Map<string, HeaderFinding>(report.findings.map((finding) => [finding.id, finding]));
  return expectations.filter((expectation) => expectation.enabled).map((expectation) => {
    const finding = findings.get(expectation.ruleId);
    if (!finding) return { id: expectation.id, title: expectation.title, status: "inconclusive", evidence: "The requested rule was not captured in this report." };
    if (expectation.requirement === "must-pass") return { id: expectation.id, title: expectation.title, status: finding.status === "pass" ? "pass" : "fail", evidence: `${finding.title} is ${finding.status}.` };
    const ratio = finding.weight ? finding.earned / finding.weight : 0;
    return { id: expectation.id, title: expectation.title, status: ratio >= (expectation.minimumEarnedRatio ?? 1) ? "pass" : "fail", evidence: `${finding.title} earned ${Math.round(ratio * 100)}% of its available points.` };
  });
}
