import type { HeaderFinding, ScanResult } from "./types";

export type ComparisonClassification = "improved" | "unchanged" | "potential-regression" | "confirmed-regression" | "accepted-difference" | "inconclusive" | "not-comparable";

export interface RegressionFinding {
  id: string;
  title: string;
  classification: Exclude<ComparisonClassification, "not-comparable">;
  evidence: string;
  baseline?: string | null;
  current?: string | null;
  previousStatus?: HeaderFinding["status"];
  currentStatus?: HeaderFinding["status"];
  previousEarned?: number;
  currentEarned?: number;
}

export interface ComparisonResult {
  comparable: boolean;
  classification: ComparisonClassification;
  scoreDelta: number | null;
  findings: RegressionFinding[];
  methodologyVersion: string;
}

function semanticValue(finding: HeaderFinding): string {
  if (finding.id === "content-security-policy") return (finding.value ?? "").replace(/'nonce-[^']+'/gi, "'nonce-<redacted>'");
  return (finding.value ?? "").trim().toLowerCase();
}

/** Compares evaluated findings, avoiding false regressions from rotating CSP nonces. */
export function compareReports(baseline: ScanResult, current: ScanResult): ComparisonResult {
  if (baseline.methodologyVersion !== current.methodologyVersion) return {
    comparable: false, classification: "not-comparable", scoreDelta: null, methodologyVersion: current.methodologyVersion,
    findings: [{ id: "methodology", title: "Methodology changed", classification: "inconclusive", evidence: `Baseline ${baseline.methodologyVersion} cannot be directly compared with ${current.methodologyVersion}.` }],
  };
  const findings: RegressionFinding[] = [];
  const currentById = new Map(current.findings.map((finding) => [finding.id, finding]));
  for (const before of baseline.findings) {
    const after = currentById.get(before.id);
    if (!after) {
      findings.push({ id: before.id, title: before.title, classification: "inconclusive", evidence: "The current report does not contain this control." });
      continue;
    }
    const points = { previousStatus: before.status, currentStatus: after.status, previousEarned: before.earned, currentEarned: after.earned };
    const beforeRank = before.status === "pass" ? 2 : before.status === "warn" ? 1 : 0;
    const afterRank = after.status === "pass" ? 2 : after.status === "warn" ? 1 : 0;
    if (afterRank < beforeRank) findings.push({ ...points, id: before.id, title: before.title, classification: "confirmed-regression", evidence: `${before.title} weakened from ${before.status} to ${after.status}.`, baseline: semanticValue(before), current: semanticValue(after) });
    else if (afterRank > beforeRank) findings.push({ ...points, id: before.id, title: before.title, classification: "improved", evidence: `${before.title} improved from ${before.status} to ${after.status}.`, baseline: semanticValue(before), current: semanticValue(after) });
    else if (semanticValue(before) !== semanticValue(after) || before.earned !== after.earned) findings.push({ ...points, id: before.id, title: before.title, classification: "potential-regression", evidence: `${before.title} changed while retaining the same rule status. Review the policy details and earned points.`, baseline: semanticValue(before), current: semanticValue(after) });
    else findings.push({ ...points, id: before.id, title: before.title, classification: "unchanged", evidence: `${before.title} retained its evaluated status.`, baseline: semanticValue(before), current: semanticValue(after) });
  }
  if (findings.some((item) => item.classification === "inconclusive") || baseline.findings.length !== current.findings.length) {
    return { comparable: false, classification: "inconclusive", scoreDelta: null, findings, methodologyVersion: current.methodologyVersion };
  }
  const scoreDelta = current.score - baseline.score;
  const classification: ComparisonClassification = findings.some((finding) => finding.classification === "confirmed-regression") ? "confirmed-regression" : findings.some((finding) => finding.classification === "potential-regression") || scoreDelta < 0 ? "potential-regression" : findings.some((finding) => finding.classification === "improved") || scoreDelta > 0 ? "improved" : "unchanged";
  return { comparable: true, classification, scoreDelta, findings, methodologyVersion: current.methodologyVersion };
}
