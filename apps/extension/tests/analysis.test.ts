import { describe, expect, it } from "vitest";
import { analyzeCapturedResponse } from "../services/analysis/analyze";

describe("browser capture adapter", () => {
  it("redacts cookie values before analysis output", () => {
    const report = analyzeCapturedResponse({ url: "https://example.com/", statusCode: 200, capturedAt: "2026-01-01T00:00:00.000Z", redirectChain: [], responseHeaders: [{ name: "set-cookie", value: "session=secret-value; Secure; HttpOnly; SameSite=Lax" }] }, { source: "browser-response", coverage: "partial", capturedAt: "2026-01-01T00:00:00.000Z" });
    expect(JSON.stringify(report)).not.toContain("secret-value");
    expect(JSON.stringify(report)).toContain("session");
  });
  it("evaluates captured headers locally without a server request", () => {
    const report = analyzeCapturedResponse({ url: "https://example.com/", statusCode: 200, capturedAt: "2026-01-01T00:00:00.000Z", redirectChain: [], responseHeaders: [
      { name: "content-security-policy", value: "script-src 'nonce-a' 'strict-dynamic'; object-src 'none'; base-uri 'self'" },
      { name: "strict-transport-security", value: "max-age=31536000" }, { name: "x-frame-options", value: "DENY" }, { name: "x-content-type-options", value: "nosniff" }, { name: "referrer-policy", value: "strict-origin" }, { name: "permissions-policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }, { source: "browser-response", coverage: "complete", capturedAt: "2026-01-01T00:00:00.000Z" });
    expect(report.score).toBe(100);
    expect(report.capture.source).toBe("browser-response");
  });
});
