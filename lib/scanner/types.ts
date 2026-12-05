export type Severity = "critical" | "high" | "medium" | "low" | "secure";
export type RuleStatus = "pass" | "warn" | "fail";
export type Confidence = "high" | "medium";

export interface RuleAssessment {
  status: RuleStatus;
  summary: string;
  severity?: Exclude<Severity, "secure">;
  earnedRatio?: number;
  evidence?: string[];
  confidence?: Confidence;
}

export interface EvaluationContext {
  url?: URL;
}

export interface HeaderRule {
  id: string;
  header: string;
  title: string;
  description: string;
  recommendation: string;
  attackVector: string;
  severity: Exclude<Severity, "secure">;
  weight: number;
  standard: string;
  evaluate: (value: string | null, headers: Headers, context?: EvaluationContext) => RuleAssessment;
}

export interface HeaderFinding {
  id: string;
  header: string;
  title: string;
  value: string | null;
  description: string;
  recommendation: string;
  attackVector: string;
  severity: Severity;
  status: RuleStatus;
  summary: string;
  weight: number;
  earned: number;
  standard: string;
  evidence: string[];
  confidence: Confidence;
}

export interface ScanResult {
  methodologyVersion: "2.2";
  requestedUrl: string;
  finalUrl: string;
  statusCode: number;
  scannedAt: string;
  durationMs: number;
  redirectChain: RedirectHop[];
  score: number;
  grade: string;
  passed: number;
  total: number;
  findings: HeaderFinding[];
  observations: SecurityObservation[];
  tls: TlsDetails | null;
  audit?: AuditFinding[];
}

export interface AuditFinding {
  id: string;
  category: "HTTP policies" | "Cookies and cache" | "Transport" | "HTML";
  title: string;
  status: "pass" | "review" | "not-applicable" | "inconclusive";
  severity: "medium" | "low" | "info";
  confidence: Confidence;
  evidence: string;
  recommendation: string;
}

export interface SecurityObservation {
  id: string;
  title: string;
  status: "configured" | "advisory" | "disclosure";
  value: string | null;
  summary: string;
}

export interface TlsDetails {
  protocol: string;
  validFrom: string;
  validTo: string;
  daysRemaining: number;
  issuer: string;
}

export interface RedirectHop {
  url: string;
  statusCode: number;
}
