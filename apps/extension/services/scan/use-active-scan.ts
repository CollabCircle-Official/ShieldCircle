import { useEffect, useRef, useState } from "react";
import { browser } from "wxt/browser";
import type { ExtensionReport } from "@shieldcircle/contracts";
import type { ExtensionMessage } from "../messaging/protocol";
import type { ScanOperation } from "./coordinator";
import { scanMessages, type ScanCode } from "./quick";
import { permissionPattern, scanOrigin, type ScanMode } from "./target";

type LiveSession = { state: "armed" | "capturing" | "complete" | "incomplete" | "expired" | "cancelled"; report?: ExtensionReport; note?: string; expires?: number };
type Active = { tab?: chrome.tabs.Tab; operation?: ScanOperation; live?: LiveSession };
type Reply = { ok: boolean; code?: ScanCode; operationId?: string; error?: string };
export function send<T>(message: ExtensionMessage): Promise<T> {
  return browser.runtime.sendMessage(message) as Promise<T>;
}

export function useActiveScan() {
  const [active, setActive] = useState<Active>({});
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const startLock = useRef(false);
  const generation = useRef(0);
  const { tab, operation, live } = active;
  const updateRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    let mounted = true;
    function update(reset = false) {
      const generationId = ++generation.current;
      if (reset) setActive({});
      void (async () => {
        const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
        const tabId = tab?.id;
        const [operation, capture] = tabId === undefined ? [] : await Promise.all([
          send<ScanOperation | undefined>({ type: "SCAN_STATUS", tabId }),
          send<{ session?: LiveSession }>({ type: "CAPTURE_STATUS", tabId }),
        ]);
        if (mounted && generation.current === generationId) setActive({ tab, operation, live: capture?.session });
      })().catch(() => { if (mounted && generation.current === generationId) setError("Scan status is unavailable. Reopen ShieldCircle to try again."); });
    }
    updateRef.current = () => update();
    const activate = () => { setError(""); update(true); };
    const changed = (message: { type?: string }) => { if (message.type === "CAPTURE_CHANGED") update(); };
    const tabUpdated = (_id: number, change: { url?: string }) => { if (change.url) update(); };
    const timer = window.setTimeout(() => update(), 0);
    browser.tabs.onActivated.addListener(activate);
    browser.tabs.onUpdated.addListener(tabUpdated);
    browser.windows.onFocusChanged.addListener(activate);
    browser.runtime.onMessage.addListener(changed);
    return () => {
      mounted = false;
      window.clearTimeout(timer);
      browser.tabs.onActivated.removeListener(activate);
      browser.tabs.onUpdated.removeListener(tabUpdated);
      browser.windows.onFocusChanged.removeListener(activate);
      browser.runtime.onMessage.removeListener(changed);
    };
  }, []);

  const currentId = operation?.id;
  const deadline = live?.expires && (live.state === "armed" || live.state === "capturing") ? live.expires : operation?.expires;
  useEffect(() => {
    if (!deadline || deadline <= Date.now()) return;
    const timer = window.setTimeout(() => updateRef.current(), deadline - Date.now() + 50);
    return () => window.clearTimeout(timer);
  }, [currentId, deadline]);

  function start(mode: ScanMode) {
    const origin = scanOrigin(tab?.url, mode);
    const tabId = tab?.id;
    if (!origin || tabId === undefined || startLock.current) return;
    startLock.current = true;
    setStarting(true);
    setError("");
    // Send the intent first and call request in the same user-gesture stack.
    // The worker also handles onAdded when the native dialog closes this view.
    const preparing = send<Reply>({ type: "SCAN_PREPARE", tabId, mode, origin });
    const permission = browser.permissions.request({ origins: [permissionPattern(origin)] }).catch(() => false);
    void Promise.all([preparing, permission]).then(async ([reply, granted]) => {
      if (!reply.ok || !reply.operationId) throw new Error(scanMessages[reply.code ?? "WORKER_INTERRUPTED"]);
      await send({ type: "SCAN_PERMISSION", tabId, operationId: reply.operationId, granted });
    }).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : scanMessages.WORKER_INTERRUPTED))
      .finally(() => { startLock.current = false; setStarting(false); updateRef.current(); });
  }

  function cancel() {
    if (tab?.id === undefined) return;
    const type = operation && operation.state !== "live-ready" ? "SCAN_CANCEL" : "CAPTURE_CANCEL";
    void send({ type, tabId: tab.id }).then(() => updateRef.current()).catch(() => setError("Could not cancel the scan."));
  }

  const showingLive = !operation || operation.state === "live-ready";
  const liveWaiting = showingLive && (live?.state === "armed" || live?.state === "capturing");
  const busy = starting || operation?.state === "awaiting-permission" || operation?.state === "scanning" || liveWaiting;
  const report = showingLive ? live?.report : operation?.state === "completed" ? operation.report : undefined;
  const note = error || (operation && "code" in operation
    ? `${"httpStatus" in operation && operation.httpStatus ? `HTTP ${operation.httpStatus}. ` : ""}${scanMessages[operation.code]}`
    : operation?.state === "awaiting-permission" ? "Waiting for site access in Chrome."
    : operation?.state === "scanning" ? "Requesting the website homepage…"
    : liveWaiting ? "Live Page Audit is waiting. Follow a link or navigate normally to capture that response."
    : showingLive ? live?.note : undefined);
  return { tab, operation, busy, report, note, start, cancel };
}
