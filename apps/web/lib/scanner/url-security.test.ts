import { describe, expect, it } from "vitest";
import { normalizeTarget, selectConnectionTarget } from "./url-security";

describe("target normalization", () => {
  it("adds HTTPS to bare domains", () => expect(normalizeTarget("example.com").href).toBe("https://example.com/"));
  it("preserves HTTP URLs", () => expect(normalizeTarget("http://example.com/path").href).toBe("http://example.com/path"));
  it.each(["ftp://example.com", "https://user:pass@example.com", "https://example.com:8080"])("rejects unsupported target %s", (value) => {
    expect(() => normalizeTarget(value)).toThrow();
  });

  it("prefers a validated IPv4 target when both address families exist", () => {
    expect(selectConnectionTarget([
      { address: "2001:db8::1", family: 6 },
      { address: "203.0.113.10", family: 4 },
    ])).toEqual({ address: "203.0.113.10", family: 4 });
  });

  it("retains IPv6-only targets", () => {
    expect(selectConnectionTarget([{ address: "2001:db8::1", family: 6 }])).toEqual({ address: "2001:db8::1", family: 6 });
  });
});
