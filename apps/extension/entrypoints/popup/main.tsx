import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import { useEffect, useState } from "react";
import type { ExtensionReport } from "@shieldcircle/contracts";
import { BRAND } from "@shieldcircle/brand";
import { ScoreBadge, StatusBadge } from "@shieldcircle/ui";
import "../../assets/extension.css";

export default function Popup() {
  const [tab, setTab] = useState<chrome.tabs.Tab>();
  const [report, setReport] = useState<ExtensionReport>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => { void browser.tabs.query({ active: true, currentWindow: true }).then(([current]) => { setTab(current); if (current?.id) void browser.runtime.sendMessage({ type: "CAPTURE_STATUS", tabId: current.id }).then((result) => setReport(result?.session?.report)); }); }, []);
  async function startCapture() {
    if (!tab?.id || !tab.url || !/^https?:/i.test(tab.url)) { setMessage("This page cannot be inspected by the extension."); return; }
    setBusy(true); setMessage("");
    const origin = new URL(tab.url).origin + "/*";
    if (!(await browser.permissions.contains({ origins: [origin] })) && !(await browser.permissions.request({ origins: [origin] }))) { setBusy(false); setMessage("Host permission was not granted."); return; }
    await browser.runtime.sendMessage({ type: "CAPTURE_START", tabId: tab.id, url: tab.url });
    setMessage("Capture armed. Reloading this page is required to observe its response headers.");
    await browser.tabs.reload(tab.id);
    setBusy(false);
  }
  async function refresh() { if (!tab?.id) return; const result = await browser.runtime.sendMessage({ type: "CAPTURE_STATUS", tabId: tab.id }); setReport(result?.session?.report); }
  async function openSidePanel() { if (tab?.id) await browser.runtime.sendMessage({ type: "OPEN_SIDE_PANEL", tabId: tab.id }); }
  return <main className="sc-shell sc-popup"><header><span className="sc-mark">◈</span><div><strong>{BRAND.name}</strong><small>{BRAND.tagline}</small></div></header><p className="sc-page">{tab?.title ?? "Active page"}</p><code>{tab?.url ?? "No eligible page"}</code>{message && <p className="sc-message" role="status">{message}</p>}<button className="sc-primary" disabled={busy} onClick={() => void startCapture()}>{busy ? "Preparing…" : "Capture active page"}</button><button className="sc-secondary" onClick={() => void refresh()}>Refresh result</button>{report && <section className="sc-result"><ScoreBadge score={report.score} grade={report.grade}/><p><strong>{report.passed}/{report.total}</strong> scored controls fully passed.</p><StatusBadge tone={report.capture.coverage === "complete" ? "good" : "warn"}>{report.capture.coverage} capture</StatusBadge><button className="sc-secondary" onClick={() => void openSidePanel()}>Open detailed side panel</button></section>}<footer>Local browser inspection · no target data is sent to ShieldCircle</footer></main>;
}
createRoot(document.getElementById("root")!).render(<Popup />);
