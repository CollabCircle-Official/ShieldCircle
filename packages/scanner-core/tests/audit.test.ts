import { describe, expect, it } from "vitest";
import { auditResponse } from "../src/audit";

const url = new URL("https://example.com/");
const hop = { url: url.href, statusCode: 200 };

describe("advanced configuration audit", () => {
  it("reports cookie and cache concerns without exposing cookie values", () => {
    const findings = auditResponse(new Headers({ "cache-control": "public, s-maxage=20" }), url,
      ["__Host-session=secret-value; Secure; Path=/; HttpOnly; SameSite=Lax; Domain=example.com"], [hop], null, null);
    expect(findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "cookie-scope", status: "review" }),
      expect.objectContaining({ id: "cookie-cache", status: "review" }),
    ]));
    expect(JSON.stringify(findings)).not.toContain("secret-value");
  });

  it("recognizes report-only CSP and an HTTPS downgrade", () => {
    const findings = auditResponse(new Headers({ "content-security-policy-report-only": "default-src 'self'" }), url,
      [], [{ ...hop, statusCode: 302 }, { url: "http://example.com/", statusCode: 302 }, hop], null, null);
    expect(findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "csp-enforcement", status: "review" }),
      expect.objectContaining({ id: "redirect-transport", status: "review" }),
      expect.objectContaining({ id: "certificate-window", status: "inconclusive" }),
    ]));
  });

  it("resolves static references and marks incomplete coverage", () => {
    const sample = {
      html: "<!-- <script src='https://ignored.example/x.js'></script> --><base href='http://example.com/'><form action=submit></form><script src='https://cdn.example/app.js'></script>",
      complete: false,
    };
    const findings = auditResponse(new Headers(), url, [], [hop], null, sample);
    expect(findings.find(({ id }) => id === "form-transport")).toMatchObject({ status: "review" });
    expect(findings.find(({ id }) => id === "script-integrity")).toMatchObject({ status: "review", evidence: expect.stringContaining("1 of 1") });
    const truncated = auditResponse(new Headers(), url, [], [hop], null, { html: "<p>Sample</p>", complete: false });
    expect(truncated.find(({ id }) => id === "form-transport")).toMatchObject({ status: "inconclusive" });
  });
});
