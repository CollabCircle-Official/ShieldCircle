import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import { scanOrigin } from "../../services/scan/target";
import { sourceLabel } from "../../services/scan/source";
import { useActiveScan } from "../../services/scan/use-active-scan";
import { ScanScore } from "../../components/scan-score";
import "../../assets/extension.css";
import "../../assets/workspace.css";
import "../../assets/scan.css";

function Popup() {
  const { tab, report, busy, start, cancel, note } = useActiveScan();
  const [panelError, setPanelError] = useState("");
  const [intro, setIntro] = useState(false);
  const origin = scanOrigin(tab?.url, "live");
  const quick = scanOrigin(tab?.url, "quick");
  const displayedOrigin = report?.finalUrl ?? origin;
  const target = displayedOrigin ? new URL(displayedOrigin) : undefined;
  const completedQuick = report?.capture.source === "quick-scan";
  useEffect(() => {
    let mounted = true;
    const preference = completedQuick
      ? browser.storage.local.set({ "scan-intro-dismissed": true }).then(() => false)
      : browser.storage.local.get("scan-intro-dismissed").then(values => !values["scan-intro-dismissed"]);
    void preference.then(show => { if (mounted) setIntro(show); }).catch(() => undefined);
    return () => { mounted = false; };
  }, [completedQuick]);

  function openReport() {
    if (tab?.id === undefined) return;
    void browser.sidePanel.open({ tabId: tab.id }).catch(() => setPanelError("Chrome could not open the report panel."));
  }

  return <main className="sc-popup sc-shell sc-scan-popup">
    <header className="sc-product-header">
      <span className="sc-brand-mark" aria-hidden="true" />
      <div><strong>Shield<span>Circle</span></strong><small>by CollabCircle</small></div>
      <a className="sc-icon-link" href="/options.html" target="_blank" rel="noreferrer" aria-label="Open settings">⚙</a>
    </header>
    <section className="sc-target" aria-label="Scan target">
      <span aria-hidden="true">◎</span>
      <div><strong>{target?.hostname ?? "No supported website"}</strong><small>
        {report ? (report.capture.source === "quick-scan" ? "Website homepage · Quick Scan" : sourceLabel(report.capture.source))
          : quick ? "Website homepage · Fresh request" : origin ? "Live Page Audit available" : "Open an HTTP or HTTPS website"}
      </small></div>
      {target && <span className={`sc-scheme ${target.protocol === "https:" ? "sc-secure" : ""}`}>{target.protocol === "https:" ? "HTTPS" : "HTTP"}</span>}
    </section>
    {intro && origin && !busy && !report && <aside className="sc-intro">
      <p>Open a website you are authorized to assess, then select Scan Website. Chrome may ask for site access first.</p>
      <button type="button" onClick={() => {
        setIntro(false);
        void browser.storage.local.set({ "scan-intro-dismissed": true }).catch(() => undefined);
      }}>Dismiss</button>
    </aside>}
    {busy ? <section className="sc-scan-state" role="status"><span className="sc-progress" aria-hidden="true" />
      <p>{note ?? "Preparing scan…"}</p><button className="sc-secondary" onClick={cancel}>Cancel</button>
    </section> : <>
      {note && <p className="sc-message" role="status">{note}</p>}
      {report ? <>
        <ScanScore report={report} />
        <p className="sc-scan-time">Scanned {new Date(report.scannedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>
        <button className="sc-primary sc-full-action" onClick={openReport}>View Full Report <span aria-hidden="true">→</span></button>
        <div className="sc-scan-actions">
          <button className="sc-secondary" disabled={!quick && !origin} onClick={() => start(quick ? "quick" : "live")}>Scan Again</button>
          <button className="sc-secondary" disabled={!origin} onClick={() => start("live")}>Live Page Audit</button>
        </div>
      </> : <div className="sc-scan-start">
        <p>{quick ? "Review this website’s security configuration." : origin ? "Inspect an explicitly selected page navigation." : "Switch to a regular website to start a scan."}</p>
        {quick && <button className="sc-primary sc-full-action" onClick={() => start("quick")}>Scan Website</button>}
        {origin && <button className="sc-secondary sc-full-action" onClick={() => start("live")}>Live Page Audit</button>}
        {origin && <button className="sc-tertiary" onClick={openReport}>Open report panel</button>}
      </div>}
    </>}
    {panelError && <p role="alert">{panelError}</p>}
    <p className="sc-local">Analysis stays on this device</p>
    <nav className="sc-scan-nav" aria-label="ShieldCircle">
      <a href="/popup.html" aria-current="page"><span aria-hidden="true">◈</span>Scan</a>
      <a href="/workspace.html#reports" target="_blank" rel="noreferrer"><span aria-hidden="true">◷</span>History</a>
      <a href="/workspace.html" target="_blank" rel="noreferrer"><span aria-hidden="true">▦</span>Workspace</a>
      <a href="/options.html" target="_blank" rel="noreferrer"><span aria-hidden="true">⚙</span>Settings</a>
    </nav>
  </main>;
}
createRoot(document.getElementById("root")!).render(<Popup />);
