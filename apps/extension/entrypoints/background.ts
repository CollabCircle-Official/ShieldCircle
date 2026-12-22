import { defineBackground } from "wxt/utils/define-background";
import { browser } from "wxt/browser";
import { analyzeCapturedResponse, type CapturedHeaders } from "../services/analysis/analyze";
import { collectDomSignals } from "../services/capture/dom";
import { isExtensionMessage, type ExtensionMessage } from "../services/messaging/protocol";
import { putEntity } from "../services/storage/db";
import type { CaptureContext, ExtensionReport } from "@shieldcircle/contracts";

interface CaptureSession { id: string; tabId: number; url: string; startedAt: string; redirects: { url: string; statusCode: number }[]; captured?: CapturedHeaders; report?: ExtensionReport; }
const SESSION_PREFIX = "capture:";
const isRedirect = (status: number) => [301, 302, 303, 307, 308].includes(status);

export default defineBackground(() => {
  const getSession = async (tabId: number): Promise<CaptureSession | undefined> => (await browser.storage.session.get(`${SESSION_PREFIX}${tabId}`))[`${SESSION_PREFIX}${tabId}`] as CaptureSession | undefined;
  const setSession = async (session: CaptureSession) => browser.storage.session.set({ [`${SESSION_PREFIX}${session.tabId}`]: session });

  async function handleHeadersReceived(details: chrome.webRequest.OnHeadersReceivedDetails) {
    if (details.type !== "main_frame" || typeof details.tabId !== "number" || details.tabId < 0) return;
    const session = await getSession(details.tabId);
    if (!session) return;
    const statusCode = details.statusCode;
    const redirectChain = [...session.redirects, { url: details.url, statusCode }];
    const captured: CapturedHeaders = { url: details.url, statusCode, responseHeaders: details.responseHeaders ?? [], redirectChain, capturedAt: new Date().toISOString() };
    if (isRedirect(statusCode)) { await setSession({ ...session, redirects: redirectChain }); return; }
    const capture: CaptureContext = { source: "browser-response", coverage: details.responseHeaders ? "partial" : "not-captured", capturedAt: captured.capturedAt, tabId: details.tabId, documentId: details.documentId, statusCode, notes: ["Browser webRequest exposes response headers for this navigation; server-side TLS metadata is not available in the extension."] };
    const report = analyzeCapturedResponse(captured, capture);
    await setSession({ ...session, redirects: redirectChain, captured, report });
  }

  // Register listeners synchronously during worker startup; async work begins inside handlers.
  browser.webRequest.onHeadersReceived.addListener((details) => { void handleHeadersReceived(details); }, { urls: ["http://*/*", "https://*/*"] }, ["responseHeaders", "extraHeaders"]);
  browser.tabs.onRemoved.addListener((tabId) => { void browser.storage.session.remove(`${SESSION_PREFIX}${tabId}`); });
  browser.tabs.onUpdated.addListener((tabId, changeInfo) => { if (changeInfo.url) void browser.storage.session.remove(`${SESSION_PREFIX}${tabId}`); });

  browser.runtime.onMessage.addListener((raw: unknown, sender) => {
    if (!isExtensionMessage(raw)) return Promise.resolve({ ok: false, error: "Invalid message." });
    const message = raw as ExtensionMessage;
    if (sender.id !== browser.runtime.id) return Promise.resolve({ ok: false, error: "Unexpected sender." });
    return (async () => {
      if (message.type === "CAPTURE_START") {
        if (sender.tab?.id !== undefined && sender.tab.id !== message.tabId) return { ok: false, error: "Tab context mismatch." };
        await setSession({ id: crypto.randomUUID(), tabId: message.tabId, url: message.url, startedAt: new Date().toISOString(), redirects: [] });
        return { ok: true };
      }
      if (message.type === "CAPTURE_STATUS") return { ok: true, session: await getSession(message.tabId) };
      if (message.type === "CAPTURE_DOM") {
        const session = await getSession(message.tabId);
        if (!session?.report || session.report.id !== message.reportId) return { ok: false, error: "The capture is no longer current." };
        const result = await browser.scripting.executeScript({ target: { tabId: message.tabId }, func: collectDomSignals });
        if (!result[0]?.result) return { ok: false, error: "DOM inspection was unavailable." };
        const report = { ...session.report, capture: { ...session.report.capture, coverage: "complete" as const, notes: [...(session.report.capture.notes ?? []), "Aggregate DOM signals were collected after the user initiated inspection."] } };
        await setSession({ ...session, report });
        return { ok: true, report, signals: result[0].result };
      }
      if (message.type === "SAVE_REPORT") {
        const session = await getSession(message.tabId);
        const report = session?.report;
        if (!report || report.id !== message.reportId) return { ok: false, error: "The report is no longer available." };
        await putEntity("reports", { ...report, savedAt: new Date().toISOString() });
        return { ok: true };
      }
      if (message.type === "OPEN_SIDE_PANEL") { await browser.sidePanel.open({ tabId: message.tabId }); return { ok: true }; }
      return { ok: false, error: "Unsupported message." };
    })();
  });

  browser.runtime.onInstalled.addListener(() => { void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }); });
});
