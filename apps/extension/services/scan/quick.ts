import type { ExtensionReport } from "@shieldcircle/contracts";
import { analyzeCapturedResponse, AUDIT_HEADERS } from "../analysis/analyze";
import { scanOrigin } from "./target";

export const QUICK_TIMEOUT = 15_000;
export const MAX_ACTIVE_QUICK = 3;
export const PERMISSION_TIMEOUT = 45_000;

export const scanMessages = {
  UNSUPPORTED_PAGE: "Open a supported website to continue.",
  PERMISSION_DENIED: "Site access was not granted. Allow access to scan this website.",
  PERMISSION_REVOKED: "Site access was removed. Allow access again to start a scan.",
  NETWORK_ERROR: "The website could not be reached. Check your connection and try again.",
  TIMEOUT: "The scan timed out. Try again when the website responds.",
  REDIRECT_NOT_INSPECTABLE: "The homepage redirected. Open its final address or use Live Page Audit.",
  HEADERS_UNAVAILABLE: "Chrome did not provide a usable response header set.",
  HTTP_ERROR: "The homepage returned an HTTP error. No grade was issued.",
  SCAN_CANCELLED: "Scan cancelled.",
  SCAN_EXPIRED: "This request expired. Start a new scan when you are ready.",
  DOCUMENT_CHANGED: "The selected page changed. Start a scan for the current site.",
  BUSY: "Too many scans are active. Wait for one to finish.",
  WORKER_INTERRUPTED: "Chrome interrupted this scan. Scan again to retry.",
} as const;
export type ScanCode = keyof typeof scanMessages;
export type QuickResult = { state: "completed"; report: ExtensionReport } |
  { state: "partial" | "failed" | "cancelled"; code: ScanCode; httpStatus?: number };

export async function quickScan(origin: string, signal: AbortSignal, request: typeof fetch = fetch): Promise<QuickResult> {
  if (scanOrigin(origin, "quick") !== origin) return { state: "failed", code: "UNSUPPORTED_PAGE" };
  try {
    signal.throwIfAborted();
    const response = await request(`${origin}/`, {
      method: "GET", credentials: "omit", referrerPolicy: "no-referrer",
      cache: "no-store", redirect: "manual", signal,
    });
    try {
      const status = response.status;
      if (response.type === "opaqueredirect" || [301, 302, 303, 307, 308].includes(status)) {
        return { state: "partial", code: "REDIRECT_NOT_INSPECTABLE" };
      }
      if (status >= 400) return { state: "partial", code: "HTTP_ERROR", httpStatus: status };
      if (!response.ok || !["basic", "default"].includes(response.type)) {
        return { state: "partial", code: "HEADERS_UNAVAILABLE" };
      }
      const responseHeaders: { name: string; value: string }[] = [];
      let available = false;
      let bytes = 0;
      for (const [name, value] of response.headers) {
        available = true;
        if (name === "set-cookie" || !AUDIT_HEADERS.has(name)) continue;
        bytes += name.length + value.length;
        if (bytes > 64 * 1024) return { state: "partial", code: "HEADERS_UNAVAILABLE" };
        responseHeaders.push({ name, value });
      }
      if (!available) return { state: "partial", code: "HEADERS_UNAVAILABLE" };
      const capturedAt = new Date().toISOString();
      return { state: "completed", report: analyzeCapturedResponse({
        url: origin, statusCode: status, capturedAt, responseHeaders, redirectChain: [],
      }, { source: "quick-scan", coverage: "partial", capturedAt, statusCode: status }) };
    } finally {
      void response.body?.cancel().catch(() => undefined);
    }
  } catch {
    if (signal.aborted) {
      return signal.reason?.name === "TimeoutError" ? { state: "failed", code: "TIMEOUT" } : { state: "cancelled", code: "SCAN_CANCELLED" };
    }
    return { state: "failed", code: "NETWORK_ERROR" };
  }
}
