import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import { useEffect, useRef, useState } from "react";
import type { ExtensionReport } from "@shieldcircle/contracts";
import { ScoreBadge } from "@shieldcircle/ui";
import { ReportTools } from "./report-tools";
import "../../assets/extension.css";
import "../../assets/workspace.css";

function SidePanel() {
  const [report, setReport] = useState<ExtensionReport>();
  const [tabId, setTabId] = useState<number>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const generation = useRef(0);

  useEffect(() => {
    let mounted = true;
    const update = () => {
      const request = ++generation.current;
      void (async () => {
        const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
        const reply = tab?.id === undefined ? undefined : await browser.runtime.sendMessage({ type: "CAPTURE_STATUS", tabId: tab.id });
        if (!mounted || request !== generation.current) return;
        setTabId(tab?.id);
        setReport(reply?.session?.report);
        setNotice(reply?.session?.note ?? "");
      })().catch(() => setError("Capture status is unavailable."));
    };
    const changed = (message: {type?: string}) => { if (message.type === "CAPTURE_CHANGED") update(); };
    update();
    browser.tabs.onActivated.addListener(update);
    browser.runtime.onMessage.addListener(changed);
    return () => {
      mounted = false;
      browser.tabs.onActivated.removeListener(update);
      browser.runtime.onMessage.removeListener(changed);
    };
  }, []);

  async function act(type: "CAPTURE_DOM" | "SAVE_REPORT") {
    if (tabId === undefined || !report) return;
    const request = generation.current;
    setError("");
    try {
      const reply = await browser.runtime.sendMessage({ type, tabId, reportId: report.id });
      if (request !== generation.current) return;
      if (!reply?.ok) throw new Error(reply?.error ?? "Could not complete the action.");
      if (reply.report) setReport(reply.report);
      else setNotice("Report saved locally.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The action failed."); }
  }

  return <main className="sc-shell sc-panel">
    <header><div><strong>ShieldCircle</strong><small>Active page report</small></div></header>
    <nav aria-label="Extension pages" className="sc-actions">
      <a href={chrome.runtime.getURL("workspace.html")} target="_blank" rel="noreferrer">Workspace</a>
      <a href={chrome.runtime.getURL("options.html")} target="_blank" rel="noreferrer">Settings</a>
    </nav>
    {notice && <p role="status">{notice}</p>}{error && <p role="alert">{error}</p>}
    {!report ? <p>Arm a capture in the toolbar popup to see the next observed response.</p> : <>
      <h1>{new URL(report.finalUrl).hostname}</h1>
      <ScoreBadge score={report.score} grade={report.grade} />
      <p>HTTP {report.statusCode} · Methodology {report.methodologyVersion}</p>
      <dl>{Object.entries(report.coverage ?? {}).map(([area, value]) => <div key={area}><dt>{area}</dt><dd>{value}</dd></div>)}</dl>
      <div className="sc-actions">
        <button className="sc-primary" onClick={() => void act("CAPTURE_DOM")}>Inspect DOM</button>
        <button className="sc-secondary" onClick={() => void act("SAVE_REPORT")}>Save report</button>
      </div>
      <ReportTools report={report} />
      <h2>Scored controls</h2>
      {report.findings.map(finding => <details className="sc-finding" key={finding.id}>
        <summary>{finding.title} · {finding.status} · {finding.earned}/{finding.weight}</summary>
        <p>{finding.summary}</p><ul>{finding.evidence.map((item, index) => <li key={index}>{item}</li>)}</ul>
        <p>{finding.recommendation}</p>
      </details>)}
      <h2>Supplemental findings</h2>
      {report.audit?.map(item => <details className="sc-finding" key={item.id}><summary>{item.title} · {item.status}</summary><p>{item.evidence}</p><p>{item.recommendation}</p></details>)}
      {report.observations.map(item => <p key={item.id}><strong>{item.title}</strong> · {item.summary}</p>)}
    </>}
  </main>;
}
createRoot(document.getElementById("root")!).render(<SidePanel />);
