import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { BRAND } from "@shieldcircle/brand";
import { compareReports } from "@shieldcircle/scanner-core";
import type { Baseline, ExtensionReport, Project, StoredComparison } from "@shieldcircle/contracts";
import { deleteEntity, getEntity, listEntities, putEntity, clearAllEntities } from "../../services/storage/db";
import "../../assets/extension.css";

export default function Workspace() {
  const [reports, setReports] = useState<ExtensionReport[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [baselines, setBaselines] = useState<Baseline[]>([]);
  const [comparisons, setComparisons] = useState<StoredComparison[]>([]);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const [baselineReport, setBaselineReport] = useState("");
  const [currentReport, setCurrentReport] = useState("");

  async function refresh() {
    setReports((await listEntities("reports")).sort((a, b) => b.scannedAt.localeCompare(a.scannedAt)));
    setProjects(await listEntities("projects"));
    setBaselines(await listEntities("baselines"));
    setComparisons(await listEntities("comparisons"));
  }
  useEffect(() => { const start = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(start); }, []);

  async function addProject() {
    if (!name.trim()) return;
    const now = new Date().toISOString();
    await putEntity("projects", { id: crypto.randomUUID(), name: name.trim(), description: "", origins: [], createdAt: now, updatedAt: now });
    setName(""); await refresh();
  }
  async function createBaseline() {
    const report = await getEntity("reports", baselineReport);
    if (!report) return;
    let project = projects[0];
    if (!project) { const now = new Date().toISOString(); project = { id: crypto.randomUUID(), name: "Default project", description: "Created for the first local baseline.", origins: [new URL(report.finalUrl).origin], createdAt: now, updatedAt: now }; await putEntity("projects", project); }
    const baseline: Baseline = { id: crypto.randomUUID(), projectId: project.id, environmentId: "default-production", reportId: report.id, description: `Approved baseline for ${new URL(report.finalUrl).hostname}`, createdAt: new Date().toISOString(), revision: 1 };
    await putEntity("baselines", baseline); setNotice("Baseline created. It remains approved until you explicitly replace it."); await refresh();
  }
  async function compareSelected() {
    const baseline = await getEntity("reports", baselineReport); const current = await getEntity("reports", currentReport);
    if (!baseline || !current) return;
    const result = compareReports(baseline, current);
    await putEntity("comparisons", { ...result, id: crypto.randomUUID(), baselineReportId: baseline.id, currentReportId: current.id, createdAt: new Date().toISOString() });
    setNotice(`Comparison classified as ${result.classification}.`); await refresh();
  }
  async function deleteReport(id: string) { await deleteEntity("reports", id); await refresh(); }
  async function clearData() { if (!window.confirm("Delete all local ShieldCircle data? This cannot be undone.")) return; await clearAllEntities(); setNotice("All local data deleted."); await refresh(); }

  return <main className="sc-shell sc-workspace">
    <header><span className="sc-mark">◈</span><div><strong>{BRAND.name}</strong><small>Local workspace</small></div><button className="sc-secondary" onClick={() => void clearData()}>Delete all data</button></header>
    <p className="sc-message" role="status">{notice}</p>
    <section><h1>Saved reports</h1>{reports.length === 0 ? <p>No reports saved yet. Captures stay local until you choose Save report.</p> : <div className="sc-table">{reports.map((report) => <article key={report.id}><div><strong>{new URL(report.finalUrl).hostname}</strong><small>{new Date(report.scannedAt).toLocaleString()} · {report.capture.coverage} capture</small></div><strong>{report.grade} · {report.score}</strong><button className="sc-secondary" onClick={() => void deleteReport(report.id)}>Delete</button></article>)}</div>}</section>
    <section><h1>Projects</h1><div className="sc-inline"><input value={name} onChange={(event) => setName(event.target.value)} placeholder="Project name"/><button className="sc-primary" onClick={() => void addProject()}>Create project</button></div>{projects.map((project) => <article className="sc-card" key={project.id}><strong>{project.name}</strong><small>{project.origins.length} authorized origins</small></article>)}</section>
    <section><h1>Baselines and comparisons</h1><p>Comparisons are explicit and local. Rotating CSP nonces are normalized; methodology changes are not comparable.</p><div className="sc-inline"><select value={baselineReport} onChange={(event) => setBaselineReport(event.target.value)}><option value="">Choose baseline report</option>{reports.map((report) => <option value={report.id} key={report.id}>{new URL(report.finalUrl).hostname} · {report.grade} · {new Date(report.scannedAt).toLocaleDateString()}</option>)}</select><button className="sc-secondary" onClick={() => void createBaseline()} disabled={!baselineReport}>Create baseline</button></div><div className="sc-inline"><select value={currentReport} onChange={(event) => setCurrentReport(event.target.value)}><option value="">Choose current report</option>{reports.map((report) => <option value={report.id} key={report.id}>{new URL(report.finalUrl).hostname} · {report.grade} · {new Date(report.scannedAt).toLocaleDateString()}</option>)}</select><button className="sc-primary" onClick={() => void compareSelected()} disabled={!baselineReport || !currentReport}>Compare reports</button></div>{baselines.map((baseline) => <article className="sc-card" key={baseline.id}><strong>Approved baseline</strong><small>{baseline.description} · revision {baseline.revision}</small></article>)}{comparisons.map((comparison) => <article className="sc-card" key={comparison.id}><strong>{comparison.classification}</strong><small>Score delta: {comparison.scoreDelta ?? "not comparable"} · {comparison.findings.length} evaluated changes</small></article>)}</section>
    <p className="sc-disclaimer">Workspace data is stored in this browser&apos;s IndexedDB. It is not sent to ShieldCircle servers.</p>
  </main>;
}
createRoot(document.getElementById("root")!).render(<Workspace />);
