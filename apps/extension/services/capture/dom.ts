export interface DomSignals { mixedContentReferences: number; insecureFormActions: number; externalScriptsWithoutIntegrity: number; metaReferrerPolicy: boolean; sandboxlessFrames: number; }

/** Runs only after a user starts a capture; it returns aggregate signals, never page text or form data. */
export function collectDomSignals(): DomSignals {
  const mixedContentReferences = [...document.querySelectorAll<HTMLElement>("[src], [href], form[action]")].filter((element) => {
    const value = element.getAttribute("src") ?? element.getAttribute("href") ?? element.getAttribute("action") ?? "";
    return location.protocol === "https:" && /^http:\/\//i.test(value);
  }).length;
  const insecureFormActions = [...document.forms].filter((form) => { try { return new URL(form.action, location.href).protocol === "http:"; } catch { return false; } }).length;
  const externalScriptsWithoutIntegrity = [...document.scripts].filter((script) => { try { return Boolean(script.src) && new URL(script.src).origin !== location.origin && !script.integrity; } catch { return false; } }).length;
  return { mixedContentReferences, insecureFormActions, externalScriptsWithoutIntegrity, metaReferrerPolicy: Boolean(document.querySelector('meta[name="referrer"]')), sandboxlessFrames: [...document.querySelectorAll("iframe")].filter((frame) => !frame.hasAttribute("sandbox")).length };
}
