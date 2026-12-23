import { describe, expect, it, vi } from "vitest";
import { quickScan } from "../services/scan/quick";
import { scanOrigin } from "../services/scan/target";
import { comparableCapture } from "../services/scan/source";

const origin = "https://example.com";
const signal = new AbortController().signal;

describe("Quick Scan", () => {
  it("derives only the homepage and rejects restricted addresses", () => {
    expect(scanOrigin(`${origin}/private?secret=yes#fragment`, "quick")).toBe(origin);
    for (const url of ["chrome://settings", "file:///data.pdf", "https://chromewebstore.google.com/item",
      "http://127.1", "http://[::1]", "http://localhost", "https://host.local", "https://example.com:8443",
      "https://user:password@example.com", "https://example.com/file.pdf"]) {
      expect(scanOrigin(url, "quick")).toBeUndefined();
    }
    expect(scanOrigin("http://127.0.0.1:8000", "live")).toBe("http://127.0.0.1:8000");
  });

  it("makes one credential-free request and reports unavailable cookie and DOM evidence", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response("discard", { headers: {
      "X-Content-Type-Options": "nosniff", "Set-Cookie": "sid=secret-cookie",
      "Content-Security-Policy": "script-src 'nonce-fake-nonce'; style-src 'sha256-FAKEHASH'",
    } }));
    const report = await quickScan(origin, signal, request);
    expect(request).toHaveBeenCalledExactlyOnceWith(`${origin}/`, {
      method: "GET", credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", redirect: "manual", signal,
    });
    expect(report).toMatchObject({ state: "completed", report: { capture: { source: "quick-scan" },
      coverage: { cookies: "unavailable", dom: "not-inspected", redirects: "not-inspected" } } });
    expect(JSON.stringify(report)).not.toMatch(/secret-cookie|fake-nonce|FAKEHASH/);
    if (report.state !== "completed") throw new Error("Expected a report.");
    expect(comparableCapture(report.report, { ...report.report, capture: { ...report.report.capture, source: "live-page-audit" } })).toBe(false);
  });

  it.each([301, 302, 307, 308])("stops on redirect %i", async (status) => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status, headers: { Location: "https://other.example.com/private" } }));
    expect(await quickScan(origin, signal, request)).toEqual({ state: "partial", code: "REDIRECT_NOT_INSPECTABLE" });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it.each([401, 403, 404, 429, 500, 503])("does not grade HTTP %i", async (status) => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status }));
    expect(await quickScan(origin, signal, request)).toEqual({ state: "partial", code: "HTTP_ERROR", httpStatus: status });
  });

  it("grades a 204 only with observable metadata and leaves 304 inconclusive", async () => {
    const request = vi.fn<typeof fetch>();
    request.mockResolvedValueOnce(new Response(null, { status: 204, headers: { "X-Content-Type-Options": "nosniff" } }));
    request.mockResolvedValueOnce(new Response(null, { status: 304 }));
    expect(await quickScan(origin, signal, request)).toMatchObject({ state: "completed", report: { statusCode: 204 } });
    expect(await quickScan(origin, signal, request)).toEqual({ state: "partial", code: "HEADERS_UNAVAILABLE" });
  });

  it("distinguishes connection failure, cancellation and timeout without assigning a grade", async () => {
    const request = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("private failure detail"));
    expect(await quickScan(origin, signal, request)).toEqual({ state: "failed", code: "NETWORK_ERROR" });
    expect(await quickScan(origin, AbortSignal.abort(), request)).toEqual({ state: "cancelled", code: "SCAN_CANCELLED" });
    expect(await quickScan(origin, AbortSignal.abort(new DOMException("elapsed", "TimeoutError")), request)).toEqual({ state: "failed", code: "TIMEOUT" });
    expect(request).toHaveBeenCalledTimes(1);
  });
});
