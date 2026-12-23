import { parse, type DefaultTreeAdapterTypes } from "parse5";
import { analyzeCsp, parseCsp } from "./csp";
import type { AuditFinding, RedirectHop, TlsDetails } from "./types";

type Sample = { html: string; complete: boolean };

export function auditResponse(
  headers: Headers, url: URL, cookies: string[], hops: RedirectHop[],
  tls: TlsDetails | null, sample: Sample | null,
): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const add = (
    category: AuditFinding["category"], id: string, title: string, status: AuditFinding["status"],
    evidence: string, recommendation: string, severity: AuditFinding["severity"] = "low",
  ) => findings.push({
    category, id, title, status, evidence, recommendation,
    severity: status === "review" ? severity : "info",
    confidence: status === "inconclusive" || category === "HTML" ? "medium" : "high",
  });

  const csp = headers.get("content-security-policy");
  const reportOnly = headers.has("content-security-policy-report-only");
  const policies = csp ? parseCsp(csp) : [];
  add("HTTP policies", "csp-enforcement", "CSP enforcement", policies.length ? "pass" : "review",
    `${policies.length} enforced policy/policies. Report-only policy ${reportOnly ? "present" : "absent"}.`,
    "Validate the enforced policy in browser tests before promoting report-only rules.", "medium");
  if (csp && policies.length) {
    const analysis = analyzeCsp(csp);
    const weak = analysis.hasUnsafeEval || analysis.unsafeInlineEffective;
    add("HTTP policies", "csp-script-tokens", "CSP script allowances", weak ? "review" : "pass",
      `Effective inline allowance in at least one parsed policy: ${analysis.unsafeInlineEffective ? "yes" : "no"}. Unsafe eval token: ${analysis.hasUnsafeEval ? "present" : "absent"}.`,
      "Review each policy and remove unnecessary script allowances after testing the application.");
  }
  const cors = headers.get("access-control-allow-origin")?.trim();
  const credentials = headers.get("access-control-allow-credentials") === "true";
  const corsReview = cors === "null" || (cors === "*" && credentials) || Boolean(cors?.includes(","));
  add("HTTP policies", "cors-combination", "Observed CORS policy", !cors ? "not-applicable" : corsReview ? "review" : "pass",
    !cors ? "No origin allowance on this response." : `Origin allowance: ${cors === "*" ? "wildcard" : cors === "null" ? "null" : cors.includes(",") ? "multiple values" : "single value"}. Credentials flag: ${credentials ? "present" : "absent"}.`,
    "Review cross-origin access against the origins intended to read this response. Origin-specific behavior requires separate verification.");
  const coop = headers.get("cross-origin-opener-policy")?.trim();
  const coep = headers.get("cross-origin-embedder-policy")?.trim();
  const isolation = coop === "same-origin" && (coep === "require-corp" || coep === "credentialless");
  add("HTTP policies", "isolation-pair", "Cross-origin isolation headers", isolation ? "pass" : "not-applicable",
    isolation ? "The standard COOP and COEP header pair is present." : "The standard header pair was not observed. Isolation is application-dependent.",
    "For features that require isolation, confirm crossOriginIsolated in the browser.");
  const xfo = headers.get("x-frame-options")?.trim().toLowerCase();
  const framePolicies = policies.filter((policy) => policy.has("frame-ancestors"));
  if (xfo && framePolicies.length) {
    const aligns = framePolicies.every((policy) => {
      const sources = policy.get("frame-ancestors") ?? [];
      return sources.length === 1 &&
        ((xfo === "deny" && sources[0] === "'none'") || (xfo === "sameorigin" && sources[0] === "'self'"));
    });
    add("HTTP policies", "framing-alignment", "Modern and legacy framing policy",
      aligns ? "pass" : "review",
      "CSP frame-ancestors and X-Frame-Options are both present.",
      "Check that the legacy header and enforced CSP express the intended embedding policy.");
  }
  const hsts = headers.get("strict-transport-security");
  if (hsts) {
    const maxAges = hsts.split(";").map((part) => part.trim()).filter((part) => /^max-age\b/i.test(part));
    const match = maxAges.length === 1 ? /^max-age\s*=\s*(?:"([0-9]+)"|([0-9]+))$/i.exec(maxAges[0]) : null;
    const effective = url.protocol === "https:" && match !== null && Number(match[1] ?? match[2]) > 0;
    add("HTTP policies", "hsts-directive", "HSTS directive quality", effective ? "pass" : "review",
      effective ? "HTTPS response with one positive max-age directive." : "HSTS was observed without a usable positive max-age over HTTPS.",
      "Serve one valid HSTS policy on HTTPS responses and choose its scope after reviewing subdomain readiness.");
  }

  let weakCookies = 0;
  for (const cookie of cookies) {
    const [pair, ...parts] = cookie.split(";");
    const name = pair.split("=", 1)[0].trim();
    const attrs = new Map(parts.map((part) => {
      const [key, value] = part.trim().split("=", 2);
      return [key.toLowerCase(), value?.trim().toLowerCase()];
    }));
    const sameSite = attrs.get("samesite");
    const prefixInvalid = (name.startsWith("__Secure-") || name.startsWith("__Host-")) &&
      (!attrs.has("secure") || url.protocol !== "https:" ||
        (name.startsWith("__Host-") && (attrs.has("domain") || attrs.get("path") !== "/")));
    if (prefixInvalid || attrs.has("domain") || !attrs.has("secure") || !attrs.has("httponly") ||
      !sameSite || !["strict", "lax", "none"].includes(sameSite)) weakCookies += 1;
  }
  add("Cookies and cache", "cookie-scope", "Cookie attributes and scope", !cookies.length ? "not-applicable" : weakCookies ? "review" : "pass",
    `${weakCookies} of ${cookies.length} Set-Cookie fields merit review. Cookie values are omitted.`,
    "Check session cookies for Secure, HttpOnly, intentional SameSite and host scope. Verify __Host- and __Secure- requirements where used.");
  const cache = headers.get("cache-control") ?? "";
  const directives = cache.toLowerCase().split(",").map((part) => part.trim().split("=", 1)[0]);
  const sharedCache = !directives.includes("private") && !directives.includes("no-store") &&
    (directives.includes("public") || directives.includes("s-maxage"));
  add("Cookies and cache", "cookie-cache", "Cookie-setting response cache policy",
    !cookies.length ? "not-applicable" : sharedCache ? "review" : "inconclusive",
    sharedCache ? "Set-Cookie and an explicit shared-cache directive were observed." : "No matching cookie and explicit shared-cache combination was observed.",
    "Verify CDN caching behavior. Personalized responses should have an explicit policy that prevents shared caching.");

  const downgrade = hops.some((hop, index) => hop.url.startsWith("http:") && hops[index - 1]?.url.startsWith("https:"));
  add("Transport", "redirect-transport", "HTTPS redirect continuity", downgrade || url.protocol !== "https:" ? "review" : "pass",
    `${hops.length} response(s) observed. HTTPS-to-HTTP transition: ${downgrade ? "yes" : "no"}. Final scheme: ${url.protocol}`,
    "Keep HTTPS links and redirects on HTTPS, then retest the same entry URL.", "medium");
  add("Transport", "certificate-window", "Certificate renewal window",
    url.protocol !== "https:" ? "not-applicable" : !tls ? "inconclusive" : tls.daysRemaining < 14 ? "review" : "pass",
    tls ? `Negotiated ${tls.protocol}. Certificate expires in ${tls.daysRemaining} day(s).` : "Certificate metadata was unavailable for this response.",
    "Verify automated renewal and check the certificate served by the deployment.", "medium");

  let insecureForms = 0;
  let externalScripts = 0;
  let missingIntegrity = 0;
  if (sample) {
    const document = parse(sample.html, { scriptingEnabled: true });
    const nodes: DefaultTreeAdapterTypes.Node[] = [document];
    let base = url;
    let foundBase = false;
    const resources: { tag: string; ref: string; integrity: boolean }[] = [];
    while (nodes.length) {
      const node = nodes.pop()!;
      if ("childNodes" in node) {
        for (let index = node.childNodes.length - 1; index >= 0; index--) nodes.push(node.childNodes[index]);
      }
      if (!("tagName" in node) || node.namespaceURI !== "http://www.w3.org/1999/xhtml") continue;
      const attrs = new Map(node.attrs.map(({ name, value }) => [name, value]));
      if (node.tagName === "base" && !foundBase && attrs.has("href")) {
        foundBase = true;
        try { base = new URL(attrs.get("href")!, url); } catch { /* Ignore malformed base URLs. */ }
      }
      const ref = node.tagName === "form" ? attrs.get("action") : node.tagName === "script" ? attrs.get("src") : undefined;
      if (ref?.trim()) resources.push({ tag: node.tagName, ref, integrity: Boolean(attrs.get("integrity")?.trim()) });
    }
    for (const { tag, ref, integrity } of resources) {
      try {
        const target = new URL(ref, base);
        if (tag === "form" && target.protocol === "http:") insecureForms++;
        if (tag === "script" && ["http:", "https:"].includes(target.protocol) && target.origin !== url.origin) {
          externalScripts++;
          if (!integrity) missingIntegrity++;
        }
      } catch { /* Invalid references are outside this check. */ }
    }
  }
  const scope = sample?.complete ? "Returned HTML" : sample ? "Bounded HTML sample" : "No HTML sample";
  add("HTML", "form-transport", "Static form action transport",
    insecureForms ? "review" : !sample?.complete ? "inconclusive" : "pass",
    `${scope}: ${insecureForms} explicit form action(s) resolving to HTTP.`,
    "Use HTTPS form destinations and verify dynamically generated forms in a browser.", "medium");
  add("HTML", "script-integrity", "Cross-origin script integrity hints",
    missingIntegrity ? "review" : !sample?.complete ? "inconclusive" : externalScripts ? "pass" : "not-applicable",
    `${scope}: ${missingIntegrity} of ${externalScripts} observed cross-origin script(s) lacked an integrity attribute.`,
    "Consider SRI for stable third-party scripts where the provider supports it. Validate hashes and CORS in the browser.");

  return findings;
}
