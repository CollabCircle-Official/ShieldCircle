import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import { useEffect, useState } from "react";
import type { ExtensionReport } from "@shieldcircle/contracts";
import { ScoreBadge } from "@shieldcircle/ui";
import { safeOrigin } from "../../services/privacy";
import "../../assets/extension.css";
import "../../assets/workspace.css";

type Status = { state: string; report?: ExtensionReport; note?: string };

function Popup() {
  const [tab, setTab] = useState<chrome.tabs.Tab>();
  const [result, setResult] = useState<Status>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const origin = safeOrigin(tab?.url ?? "");
  const supported = origin !== "https://redacted.invalid";

  async function refresh() {
    const [current] = await browser.tabs.query({ active: true, currentWindow: true });
    setTab(current);
    const response = current?.id === undefined ? undefined : await browser.runtime.sendMessage({ type: "CAPTURE_STATUS", tabId: current.id });
    setResult(response?.session);
  }

  useEffect(() => {
    const update = () => { void refresh().catch(() => setError("Capture status is unavailable.")); };
    const changed = (message: { type?: string }) => { if (message.type === "CAPTURE_CHANGED") update(); };
    update();
    browser.runtime.onMessage.addListener(changed);
    browser.tabs.onActivated.addListener(update);
    return () => {
      browser.runtime.onMessage.removeListener(changed);
      browser.tabs.onActivated.removeListener(update);
    };
  }, []);

  async function start() {
    if (tab?.id === undefined || !supported) return;
    const url = new URL(origin);
    const origins = [`${url.protocol}//${url.hostname}/*`];
    setBusy(true);
    setError("");
    try {
      // Request access directly from the click handler.
      if (!await browser.permissions.request({ origins })) throw new Error("Site access was denied.");
      const response = await browser.runtime.sendMessage({ type: "CAPTURE_START", tabId: tab.id });
      if (!response?.ok) throw new Error(response?.error ?? "Capture could not start.");
      await refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Capture could not start."); }
    finally { setBusy(false); }
  }

  const report = result?.report;
  const waiting = result?.state === "armed" || result?.state === "capturing";
  return <main className="sc-shell sc-popup">
    <header><div><strong>ShieldCircle</strong><small>Inspect the active page</small></div></header>
    <p className="sc-page">{supported ? origin : "Unsupported page"}</p>
    <p role="status">{result?.note ?? (waiting ? "Use a safe link or enter the page address to start a new GET navigation. Capture expires in two minutes." : report ? "Response captured." : "Arm capture to observe the next navigation.")}</p>
    {error && <p role="alert" className="sc-message">{error}</p>}
    <div className="sc-actions">
      <button className="sc-primary" disabled={!supported || busy || waiting} onClick={() => void start()}>Arm capture</button>
      {waiting && <button className="sc-secondary" onClick={() => {
        if (tab?.id !== undefined) void browser.runtime.sendMessage({ type: "CAPTURE_CANCEL", tabId: tab.id }).then(refresh).catch(() => setError("Could not cancel capture."));
      }}>Cancel</button>}
      {tab?.id !== undefined && <button className="sc-secondary" onClick={() => {
        if (tab.id !== undefined) void browser.sidePanel.open({ tabId: tab.id }).catch(() => setError("Could not open the side panel."));
      }}>Side panel</button>}
    </div>
    {report && <section className="sc-result"><ScoreBadge score={report.score} grade={report.grade} /><p>{report.passed}/{report.total} controls passed</p></section>}
    <nav aria-label="Extension pages" className="sc-actions">
      <a href={chrome.runtime.getURL("workspace.html")} target="_blank" rel="noreferrer">Workspace</a>
      <a href={chrome.runtime.getURL("options.html")} target="_blank" rel="noreferrer">Settings</a>
    </nav>
  </main>;
}
createRoot(document.getElementById("root")!).render(<Popup />);
