import type { ComparisonResult, PolicyExpectation, ScanResult } from "@shieldcircle/scanner-core";
export * from "@shieldcircle/scanner-core";

export type CaptureSource = "server-response" | "browser-response" | "live-page-audit" | "quick-scan" | "imported";
export type CaptureCoverage = "complete" | "partial" | "inconclusive" | "not-captured";
export type EnvironmentKind = "local" | "development" | "testing" | "uat" | "staging" | "production" | "custom";

export interface CaptureContext {
  source: CaptureSource;
  originalSource?: Exclude<CaptureSource, "imported">;
  coverage: CaptureCoverage;
  capturedAt: string;
  tabId?: number;
  documentId?: string;
  statusCode?: number;
  notes?: string[];
}

export interface ExtensionReport extends ScanResult {
  id: string;
  capture: CaptureContext;
  savedAt?: string;
  projectId?: string;
  environmentId?: string;
  routeLabel?: string;
  release?: string;
  coverage?: {
    response: "observed";
    redirects: "observed" | "partial" | "not-inspected";
    cookies: "observed" | "unavailable";
    dom: "observed" | "partial" | "not-inspected";
    runtimeCsp: "not-inspected";
    tls: "unavailable";
  };
}

export interface Project {
  id: string;
  name: string;
  description: string;
  origins: string[];
  createdAt: string;
  updatedAt: string;
  policies?: ProjectPolicy[];
  acceptedDifferences?: AcceptedDifference[];
}

export interface ProjectPolicy extends PolicyExpectation {
  environmentId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AcceptedDifference {
  ruleId: string;
  environmentId: string;
  routeLabel: string;
  reason: string;
  createdAt: string;
  expiresAt?: string;
}

export interface Environment {
  id: string;
  projectId: string;
  name: string;
  kind: EnvironmentKind;
  routeLabel: string;
  origin?: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Baseline {
  id: string;
  projectId: string;
  environmentId: string;
  reportId: string;
  description: string;
  createdAt: string;
  revision: number;
  familyId?: string;
  name?: string;
  routeLabel?: string;
  status?: "draft" | "approved" | "archived";
  approvedAt?: string;
  revisionReason?: string;
}

export interface StoredComparison extends ComparisonResult {
  id: string;
  baselineReportId: string;
  currentReportId: string;
  createdAt: string;
  projectId?: string;
  environmentId?: string;
}


export interface UserPreferences {
  schemaVersion: 1;
  theme: "system" | "dark" | "light";
  retentionLimit: number;
  privateExports: boolean;
}
