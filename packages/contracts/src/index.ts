import type { ComparisonResult, ScanResult } from "@shieldcircle/scanner-core";
export * from "@shieldcircle/scanner-core";

export type CaptureSource = "server-response" | "browser-response" | "imported";
export type CaptureCoverage = "complete" | "partial" | "inconclusive" | "not-captured";
export type EnvironmentKind = "local" | "development" | "uat" | "staging" | "production" | "custom";

export interface CaptureContext {
  source: CaptureSource;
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
}

export interface Project {
  id: string;
  name: string;
  description: string;
  origins: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Environment {
  id: string;
  projectId: string;
  name: string;
  kind: EnvironmentKind;
  routeLabel: string;
}

export interface Baseline {
  id: string;
  projectId: string;
  environmentId: string;
  reportId: string;
  description: string;
  createdAt: string;
  revision: number;
}

export interface StoredComparison extends ComparisonResult {
  id: string;
  baselineReportId: string;
  currentReportId: string;
  createdAt: string;
}


export interface UserPreferences {
  schemaVersion: 1;
  theme: "system" | "dark" | "light";
  retentionLimit: number;
  privateExports: boolean;
}
