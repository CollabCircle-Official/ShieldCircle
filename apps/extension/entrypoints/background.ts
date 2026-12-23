import { defineBackground } from "wxt/utils/define-background";
import { browser } from "wxt/browser";
import { analyzeCapturedResponse, AUDIT_HEADERS } from "../services/analysis/analyze";
import { collectDomSignals, domFindings } from "../services/capture/dom";
import { isExtensionMessage } from "../services/messaging/protocol";
import { saveReport } from "../services/storage/db";
import { safeOrigin } from "../services/privacy";
import { createScanCoordinator } from "../services/scan/coordinator";
import { permissionPattern, scanOrigin } from "../services/scan/target";
import type { ExtensionReport, RedirectHop } from "@shieldcircle/contracts";

const PREFIX = "capture-v2:";
const LIFETIME = 120_000;
const filter = { urls: ["http://*/*", "https://*/*"], types: ["main_frame" as const] };

interface Session {
  id: string;
  origin: string;
  expires: number;
  state: "armed" | "capturing" | "complete" | "incomplete" | "cancelled" | "expired";
  requestId?: string;
  documentId?: string;
  responseAt?: number;
  redirects: RedirectHop[];
  report?: ExtensionReport;
  note?: string;
}

export default defineBackground(() => {
  const storage = browser.storage.session;
  const get = async (tabId: number) => (await storage.get(PREFIX + tabId))[PREFIX + tabId] as Session | undefined;
  const set = (tabId: number, session: Session) => storage.set({ [PREFIX + tabId]: session });
  let queue = Promise.resolve();
  function serialize<T>(operation: () => Promise<T>) {
    const pending = queue.then(operation);
    queue = pending.then(() => {}, () => {});
    return pending;
  }
  async function cleanup() {
    const records = await storage.get(null);
    const keys = Object.keys(records).filter((key) => key.startsWith("capture:") ||
      (key.startsWith(PREFIX) && (records[key] as Session).expires <= Date.now()));
    if (keys.length) await storage.remove(keys);
  }
  void serialize(cleanup).catch(() => {});
  async function startLive(tabId: number, expectedOrigin: string) {
    const tab = await browser.tabs.get(tabId);
    const origin = scanOrigin(tab.url, "live");
    if (!tab.active || !origin || origin !== expectedOrigin ||
      !await browser.permissions.contains({ origins: [permissionPattern(origin)] })) return false;
    const prior = await get(tabId);
    if (prior && prior.expires > Date.now() && ["armed", "capturing"].includes(prior.state)) return false;
    await cleanup();
    await set(tabId, { id: crypto.randomUUID(), origin, expires: Date.now() + LIFETIME, state: "armed", redirects: [] });
    return true;
  }
  const scans = createScanCoordinator((tabId, origin) => serialize(() => startLive(tabId, origin)), announce, async (tabId) => {
    const session = await get(tabId);
    return Boolean(session && session.expires > Date.now() && ["armed", "capturing"].includes(session.state));
  });
  void scans.cleanup().catch(() => undefined);
  browser.permissions.onAdded.addListener(({ origins }) => { void scans.granted(origins ?? []).catch(() => undefined); });

  browser.webRequest.onBeforeRequest.addListener((details) => {
    void serialize(async () => {
      const session = await get(details.tabId);
      if (!session || session.expires <= Date.now()) return;
      if (session.requestId === details.requestId) return;
      if (session.state !== "armed") {
        await storage.remove(PREFIX + details.tabId);
        await announce(details.tabId);
        return;
      }
      if (details.method !== "GET" || safeOrigin(details.url) !== session.origin) {
        await set(details.tabId, { ...session, state: "incomplete", note: "Capture requires an authorized GET navigation." });
        await announce(details.tabId);
        return;
      }
      await set(details.tabId, { ...session, requestId: details.requestId, state: "capturing" });
    }).catch(() => {});
  }, filter);

  browser.webRequest.onBeforeRedirect.addListener((details) => {
    void serialize(async () => {
      const session = await get(details.tabId);
      if (session?.state !== "capturing" || session.requestId !== details.requestId || session.expires <= Date.now()) return;
      const redirects = [...session.redirects, { url: safeOrigin(details.url), statusCode: details.statusCode }];
      const origin = safeOrigin(details.redirectUrl);
      const permitted = redirects.length <= 10 && await browser.permissions.contains({ origins: [permissionPattern(origin)] });
      await set(details.tabId, permitted ? { ...session, redirects } : {
        ...session, redirects, state: "incomplete", note: "The redirect chain exceeded coverage or left granted site access.",
      });
      if (!permitted) await announce(details.tabId);
    }).catch(() => {});
  }, filter);

  browser.webRequest.onHeadersReceived.addListener((details) => {
    void serialize(async () => {
      const session = await get(details.tabId);
      if (session?.state !== "capturing" || session.report || session.requestId !== details.requestId || session.expires <= Date.now()) return;
      if ([301, 302, 303, 307, 308].includes(details.statusCode)) return;
      if (details.statusCode === 304 || details.statusCode >= 400 || !details.responseHeaders?.length ||
        details.responseHeaders.reduce((length, header) => length + header.name.length + (header.value?.length ?? 0), 0) > 64 * 1024) {
        await set(details.tabId, { ...session, state: "incomplete", note: "A full response header set was unavailable. No grade was issued." });
        await announce(details.tabId);
        return;
      }
      const url = safeOrigin(details.url);
      const capturedAt = new Date().toISOString();
      const report = analyzeCapturedResponse({
        url, statusCode: details.statusCode, capturedAt,
        responseHeaders: details.responseHeaders.filter((header) => AUDIT_HEADERS.has(header.name.toLowerCase())),
        redirectChain: [...session.redirects, { url, statusCode: details.statusCode }],
      }, { source: "live-page-audit", coverage: "partial", capturedAt, statusCode: details.statusCode });
      await set(details.tabId, { ...session, report, responseAt: details.timeStamp, documentId: details.documentId ?? session.documentId });
    }).catch(() => {});
  }, filter, ["responseHeaders", "extraHeaders"]);

  browser.webRequest.onCompleted.addListener((details) => {
    void serialize(async () => {
      const session = await get(details.tabId);
      if (session?.state !== "capturing" || session.requestId !== details.requestId || session.expires <= Date.now()) return;
      const frame = session.report ? await browser.webNavigation.getFrame({ tabId: details.tabId, frameId: 0 }).catch(() => null) : null;
      await set(details.tabId, session.report ? {
        ...session, state: "complete", documentId: frame?.url === details.url ? frame.documentId : session.documentId,
      } : { ...session, state: "incomplete", note: "The browser completed navigation without a usable header capture." });
      await announce(details.tabId);
    }).catch(() => {});
  }, filter);

  browser.webNavigation.onCommitted.addListener((details) => {
    if (details.frameId !== 0) return;
    void serialize(async () => {
      const session = await get(details.tabId);
      if (!session?.report || !session.responseAt || details.timeStamp < session.responseAt) return;
      if ((!session.documentId || session.state === "capturing") && safeOrigin(details.url) === session.report.finalUrl) {
        await set(details.tabId, { ...session, documentId: details.documentId });
        await announce(details.tabId);
      } else if (session.state === "complete" && session.documentId !== details.documentId) {
        await storage.remove(PREFIX + details.tabId);
        await announce(details.tabId);
      }
    }).catch(() => {});
  });
  browser.webNavigation.onHistoryStateUpdated.addListener((details) => {
    if (details.frameId !== 0) return;
    void serialize(async () => {
      if ((await get(details.tabId))?.state === "complete") {
        await storage.remove(PREFIX + details.tabId);
        await announce(details.tabId);
      }
    }).catch(() => {});
  });

  browser.webRequest.onErrorOccurred.addListener((details) => {
    void serialize(async () => {
      const session = await get(details.tabId);
      if (session?.requestId === details.requestId) {
        await set(details.tabId, { ...session, report: undefined, state: "incomplete", note: "Navigation ended before capture could be verified." });
        await announce(details.tabId);
      }
    }).catch(() => {});
  }, filter);

  browser.tabs.onRemoved.addListener((tabId) => {
    void serialize(() => storage.remove(PREFIX + tabId)).catch(() => {});
    void scans.cancel(tabId, true).catch(() => undefined);
  });
  browser.tabs.onUpdated.addListener((tabId, change) => {
    if (!change.url) return;
    void scans.changed(tabId, change.url).catch(() => undefined);
    void serialize(async () => {
      const session = await get(tabId);
      if (session?.report && safeOrigin(change.url!) !== session.report.finalUrl) await storage.remove(PREFIX + tabId);
      await announce(tabId);
    }).catch(() => {});
  });
  browser.permissions.onRemoved.addListener(() => {
    void scans.revoked().catch(() => undefined);
    void serialize(async () => {
      const records = await storage.get(null);
      await storage.remove(Object.keys(records).filter((key) => key.startsWith(PREFIX)));
      await announce(-1);
    }).catch(() => {});
  });

  browser.runtime.onMessage.addListener((raw, sender) => {
    if (sender.id !== browser.runtime.id || !sender.url || !isExtensionMessage(raw)) return;
    const senderPage = new URL(sender.url);
    const root = chrome.runtime.getURL("");
    if (!["popup.html", "sidepanel.html", "workspace.html"].some(page => root + page === senderPage.href.split(/[?#]/, 1)[0])) return;
    const message = raw;
    if (message.type === "SCAN_PREPARE") return scans.prepare(message.tabId, message.mode, message.origin)
      .catch(() => ({ ok: false, code: "WORKER_INTERRUPTED" }));
    if (message.type === "SCAN_PERMISSION") return scans.permissionResult(message.tabId, message.operationId, message.granted);
    if (message.type === "SCAN_STATUS") return scans.status(message.tabId);
    if (message.type === "SCAN_CANCEL") return scans.cancel(message.tabId);
    if (message.type === "SAVE_REPORT") return (async () => {
      const operation = await scans.status(message.tabId);
      const live = await get(message.tabId);
      const report = operation?.state === "completed" ? operation.report : live?.state === "complete" && live.expires > Date.now() ? live.report : undefined;
      if (!report || report.id !== message.reportId) return { ok: false, error: "This report is no longer current." };
      await saveReport({ ...report, savedAt: new Date().toISOString() });
      return { ok: true };
    })().catch(() => ({ ok: false, error: "Could not save this report. Check local storage." }));
    return serialize(async () => {
      const { tabId } = message;
      const session = await get(tabId);
      if (message.type === "CAPTURE_STATUS") {
        if (session && session.expires <= Date.now()) {
          await storage.remove(PREFIX + tabId);
          return { ok: true, session: { state: "expired", note: "Capture expired. Start a new capture." } };
        }
        return { ok: true, session: session && { state: session.state, report: session.state === "complete" ? session.report : undefined, note: session.note, expires: session.expires } };
      }
      if (message.type === "CAPTURE_CANCEL") {
        if (session) await set(tabId, { ...session, report: undefined, state: "cancelled" });
        await announce(tabId);
        return { ok: true };
      }
      if (session?.state !== "complete" || !session.report || session.expires <= Date.now() || session.report.id !== message.reportId) {
        return { ok: false, error: "The capture is no longer current." };
      }
      if (message.type !== "CAPTURE_DOM") return { ok: false };
      if (!session.documentId) return { ok: false, error: "Chrome could not confirm the captured document. Capture the page again." };
      const [result] = await browser.scripting.executeScript({ target: { tabId, documentIds: [session.documentId] }, func: collectDomSignals });
      if (!result?.result || result.documentId !== session.documentId) return { ok: false, error: "The captured document is no longer available." };
      const report = {
        ...session.report,
        audit: [...(session.report.audit ?? []).filter((finding) => !finding.id.startsWith("dom-")), ...domFindings(result.result)],
        coverage: session.report.coverage && { ...session.report.coverage, dom: result.result.truncated ? "partial" as const : "observed" as const },
      };
      await set(tabId, { ...session, report });
      await announce(tabId);
      return { ok: true, report };
    }).catch(() => ({ ok: false, error: "The requested operation could not be completed." }));
  });

  browser.runtime.onInstalled.addListener(() => { void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }); });
});

async function announce(tabId: number) {
  await browser.runtime.sendMessage({ type: "CAPTURE_CHANGED", tabId }).catch(() => {});
}
