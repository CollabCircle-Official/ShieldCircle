import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import type { UserPreferences } from "@shieldcircle/contracts";
import { getPreferences, resetPreferences, savePreferences } from "../../services/storage/settings";
import { clearAllEntities, deleteReports, listEntities } from "../../services/storage/db";
import "../../assets/extension.css";
import "../../assets/workspace.css";
import "../../assets/scan.css";

function Options() {
  const [preferences, setPreferences] = useState<UserPreferences>();
  const [origins, setOrigins] = useState<string[]>([]);
  const [historySize, setHistorySize] = useState(0);
  const [storageBytes, setStorageBytes] = useState<number>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    const [settings, permissions, reports, estimate] = await Promise.all([
      getPreferences(), browser.permissions.getAll(), listEntities("reports"), navigator.storage.estimate().catch(() => undefined),
    ]);
    setPreferences(settings);
    setOrigins(permissions.origins ?? []);
    setHistorySize(reports.length);
    setStorageBytes(estimate?.usage);
  }
  useEffect(() => {
    const timer = window.setTimeout(() => void refresh().catch(() => setError("Extension settings could not load.")), 0);
    return () => window.clearTimeout(timer);
  }, []);
  async function act(work: () => Promise<unknown>, message: string) {
    setError("");
    try { await work(); await refresh(); setNotice(message); }
    catch { setError("The requested setting could not be changed."); }
  }
  return <main className="sc-shell sc-workspace">
    <header className="sc-product-header"><span className="sc-brand-mark" aria-hidden="true" /><div><strong>Shield<span>Circle</span></strong><small>by CollabCircle</small></div></header>
    <h1>ShieldCircle settings</h1>
    <nav className="sc-workspace-nav" aria-label="Extension pages"><a href="workspace.html">Workspace</a><a href="workspace.html#reports">History</a></nav>
    {notice && <p role="status">{notice}</p>}{error && <p role="alert">{error}</p>}
    {preferences ? <section className="sc-card">
      <h2>Privacy and history</h2>
      <label className="sc-label">History retention limit<input type="number" min="1" max="1000" value={preferences.retentionLimit}
        onChange={(event) => setPreferences({ ...preferences, retentionLimit: Number(event.target.value) || 1 })} /></label>
      <p>{historySize} reports are saved. Baseline references protect their reports from cleanup.</p>
      {storageBytes !== undefined && <p>Estimated extension storage: {Math.ceil(storageBytes / 1024).toLocaleString()} KiB.</p>}
      <label className="sc-check"><input type="checkbox" checked={preferences.privateExports}
        onChange={(event) => setPreferences({ ...preferences, privateExports: event.target.checked })} /> Hide target identity by default in exports</label>
      <p>All exports remove URL paths, credentials and query strings. Saving a lower limit can remove old reports that have no baseline reference.</p>
      <div className="sc-actions">
        <button className="sc-primary" onClick={() => void act(() => savePreferences(preferences), "Preferences saved.")}>Save settings</button>
        <button className="sc-secondary" onClick={() => void act(resetPreferences, "Defaults restored.")}>Reset settings</button>
        <button className="sc-secondary" disabled={!historySize} onClick={() => {
          if (confirm("Clear saved reports without baseline references?")) void act(async () => {
            const reports = await listEntities("reports");
            await deleteReports(reports.map(report => report.id));
          }, "History cleared. Reports referenced by baselines were kept.");
        }}>Clear history</button>
        <button className="sc-secondary" onClick={() => {
          if (confirm("Delete all reports, projects, baselines, comparisons and preferences?")) void act(clearAllEntities, "Local data cleared.");
        }}>Delete local data</button>
      </div>
    </section> : <p role="status">Loading settings…</p>}
    <section className="sc-card"><h2>Granted site access</h2>
      {origins.length ? <ul>{origins.map(origin => <li key={origin}><span>{origin}</span>{" "}
        <button onClick={() => void act(async () => {
          if (!await browser.permissions.remove({ origins: [origin] })) throw new Error("The permission could not be removed.");
        }, "Site access removed.")}>Revoke</button>
      </li>)}</ul> : <p>No optional site access is granted.</p>}
    </section>
    <section className="sc-card"><h2>About ShieldCircle</h2>
      <p>Version {chrome.runtime.getManifest().version} · Methodology 2.2</p>
      <p>Quick Scan requests the selected public homepage. Live Page Audit observes a navigation you initiate. Saved reports stay in this Chrome profile.</p>
      <nav className="sc-workspace-nav" aria-label="Product information">
        <a href="https://shieldcircle.vercel.app/" target="_blank" rel="noreferrer">Website</a>
        <a href="https://shieldcircle.vercel.app/methodology" target="_blank" rel="noreferrer">Methodology</a>
        <a href="https://shieldcircle.vercel.app/privacy" target="_blank" rel="noreferrer">Privacy</a>
        <a href="https://shieldcircle.vercel.app/terms" target="_blank" rel="noreferrer">Responsible use</a>
        <a href="https://github.com/CollabCircle-Official/ShieldCircle" target="_blank" rel="noreferrer">Source code</a>
      </nav>
    </section>
  </main>;
}
createRoot(document.getElementById("root")!).render(<Options />);
