export interface DomSignals {
  mixedContentReferences: number;
  insecureFormActions: number;
  externalScriptsWithoutIntegrity: number;
  metaReferrerPolicy: boolean;
  sandboxlessFrames: number;
  truncated?: boolean;
}

/** Runs only after a user starts a capture; it returns aggregate signals, never page text or form data. */
export function collectDomSignals(): DomSignals {
  const signals: DomSignals = { mixedContentReferences: 0, insecureFormActions: 0, externalScriptsWithoutIntegrity: 0,
    metaReferrerPolicy: false, sandboxlessFrames: 0, truncated: false };
  const walker = document.createTreeWalker(document, NodeFilter.SHOW_ELEMENT);
  let visited = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (++visited > 25_000) { signals.truncated = true; break; }
    const element = node as Element;
    const tag = element.localName;
    if (tag === "iframe" && !element.hasAttribute("sandbox")) signals.sandboxlessFrames++;
    if (tag === "meta" && element.getAttribute("name")?.toLowerCase() === "referrer") signals.metaReferrerPolicy = true;
    const source = element.getAttribute("src") ?? (tag === "link" ? element.getAttribute("href") : null);
    try {
      if (source?.trim()) {
        const url = new URL(source, document.baseURI);
        if (location.protocol === "https:" && url.protocol === "http:") signals.mixedContentReferences++;
        if (tag === "script" && /^https?:$/.test(url.protocol) && url.origin !== location.origin && !element.getAttribute("integrity")?.trim()) signals.externalScriptsWithoutIntegrity++;
      }
      if (tag === "form" && new URL((element as HTMLFormElement).action, document.baseURI).protocol === "http:") signals.insecureFormActions++;
    } catch { /* Skip malformed URLs and continue inspecting the document. */ }
  }
  return signals;
}
import type { AuditFinding } from "@shieldcircle/contracts";


export function domFindings(signals: DomSignals): AuditFinding[] {
  const checks = [
    ["mixed", "Potential insecure references", signals.mixedContentReferences, "Review whether the referenced resources are loaded over HTTPS."],
    ["forms", "HTTP form destinations", signals.insecureFormActions, "Use HTTPS for form submissions."],
    ["integrity", "Cross-origin scripts without integrity", signals.externalScriptsWithoutIntegrity, "Review whether stable external scripts can use Subresource Integrity."],
    ["frames", "Frames without sandbox", signals.sandboxlessFrames, "Consider a sandbox for embedded content where compatible."],
  ] as const;
  return [
    ...checks.map(([id, title, count, recommendation]): AuditFinding => ({
      id: `dom-${id}`, title, category: "HTML", status: count ? "review" : signals.truncated ? "inconclusive" : "pass",
      evidence: `${count} matching element(s) in the ${signals.truncated ? "bounded DOM sample" : "current main document"}.`,
      recommendation, confidence: "medium", severity: count ? "low" : "info",
    })),
    { id: "dom-referrer", title: "HTML referrer policy", category: "HTML",
      status: signals.metaReferrerPolicy ? "pass" : signals.truncated ? "inconclusive" : "not-applicable", confidence: "medium", severity: "info",
      evidence: signals.metaReferrerPolicy ? "A referrer meta element is present." : "A referrer meta element was not observed.",
      recommendation: "Verify the effective referrer policy for the page." },
  ];
}
