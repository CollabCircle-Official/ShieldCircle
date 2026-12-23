import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import type { ExtensionReport } from "@shieldcircle/contracts";
import { ReportTools } from "./report-tools";
import { ScanScore } from "../../components/scan-score";
import { send, useActiveScan } from "../../services/scan/use-active-scan";
import { scanOrigin } from "../../services/scan/target";
import { sourceLabel } from "../../services/scan/source";
import "../../assets/extension.css";
import "../../assets/workspace.css";
import "../../assets/scan.css";

function SidePanel() {
  const { tab, report: current, busy, note, start, cancel } = useActiveScan();
  const [notice, setNotice] = useState("");
  const [refined, setRefined] = useState<ExtensionReport>();
  const report = current && (refined?.id === current.id ? refined : current);
  const reportId = report?.id;
  useEffect(() => {
    const timer = setTimeout(() => setNotice(""), 0);
    return () => clearTimeout(timer);
  }, [reportId]);
  const live = report?.capture.source === "browser-response" || report?.capture.source === "live-page-audit";
  async function act(type: "CAPTURE_DOM" | "SAVE_REPORT") {
    if (tab?.id === undefined || !report) return;
    try {
      const reply = await send<{ ok: boolean; error?: string; report?: ExtensionReport }>({ type, tabId: tab.id, reportId: report.id });
      if (!reply?.ok) throw new Error(reply?.error ?? "Could not complete this action.");
      if (reply.report) setRefined(reply.report);
      setNotice(reply.report ? "DOM audit updated." : "Report saved locally.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "The action failed."); }
  }

  return <main className="sc-shell sc-panel sc-report-panel">
    <header className="sc-product-header"><span className="sc-brand-mark" aria-hidden="true" /><div><strong>Shield<span>Circle</span></strong><small>Security report</small></div></header>
    <nav aria-label="Extension pages" className="sc-actions"><a href="/workspace.html" target="_blank" rel="noreferrer">Workspace</a><a href="/options.html" target="_blank" rel="noreferrer">Settings</a></nav>
    {(notice || note) && <p role="status" className="sc-message">{notice || note}</p>}
    {busy && <button onClick={cancel}>Cancel</button>}
    {!report ? <section className="sc-card">
      <h1>Ready to review</h1><p>Scan a website from the toolbar or start a Live Page Audit to observe a navigation.</p>
      {scanOrigin(tab?.url, "quick") && <button className="sc-primary" disabled={busy} onClick={() => start("quick")}>Scan Website</button>}
      {scanOrigin(tab?.url, "live") && <button className="sc-secondary" disabled={busy} onClick={() => start("live")}>Live Page Audit</button>}
    </section> : <>
      <h1>{new URL(report.finalUrl).hostname}</h1>
      <p>{sourceLabel(report.capture.source)} · HTTP {report.statusCode} · {new Date(report.scannedAt).toLocaleString()}</p>
      <ScanScore report={report} />
      <p>{live ? "Observed browser navigation." : "Fresh homepage response. DOM and cookie attributes were unavailable in this scan."}</p>
      <details className="sc-card"><summary>Observation coverage</summary>
        <dl>{Object.entries(report.coverage ?? {}).map(([area, value]) => <div key={area}><dt>{area}</dt><dd>{value.replaceAll("-", " ")}</dd></div>)}</dl>
      </details>
      <div className="sc-actions">
        <button className="sc-primary" onClick={() => void act("SAVE_REPORT")}>Save report</button>
        {live && <button className="sc-secondary" onClick={() => void act("CAPTURE_DOM")}>Inspect DOM</button>}
        {scanOrigin(tab?.url, "quick") && <button className="sc-secondary" disabled={busy} onClick={() => start("quick")}>Scan Again</button>}
      </div>
      <ReportTools report={report} />
      <h2>Scored controls</h2>
      {report.findings.map(finding => <details className="sc-finding" key={finding.id}>
        <summary><strong>{finding.title}</strong><span>{finding.status} · {finding.earned}/{finding.weight}</span></summary>
        <p>{finding.summary}</p><ul>{finding.evidence.map((item, index) => <li key={index}>{item}</li>)}</ul>
        <p>{finding.attackVector} · {finding.severity}</p><p>{finding.recommendation}</p>
      </details>)}
      <h2>Supplemental findings</h2>
      {[...new Set(report.audit?.map(item => item.category))].map(category => <section key={category}>
        <h3>{category}</h3>
        {report.audit?.filter(item => item.category === category).map(item => <details className="sc-finding" key={item.id}>
          <summary>{item.title} · {item.status}</summary><p>{item.evidence}</p><p>{item.recommendation}</p>
        </details>)}
      </section>)}
      {report.observations.map(item => <p key={item.id}><strong>{item.title}</strong> · {item.summary}</p>)}
    </>}
  </main>;
}
createRoot(document.getElementById("root")!).render(<SidePanel />);
