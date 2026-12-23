import { createRoot } from "react-dom/client";
import { useEffect, useState, type FormEvent } from "react";
import { compareReports, evaluateExpectations, HEADER_RULES } from "@shieldcircle/scanner-core";
import type { Baseline, Environment, EnvironmentKind, ExtensionReport, Project, StoredComparison } from "@shieldcircle/contracts";
import { clearAllEntities, deleteEntity, deleteReports, listEntities, putEntity, saveReport } from "../../services/storage/db";
import { importReportFile } from "../../services/import/report";
import { safeOrigin } from "../../services/privacy";
import { ReportTools } from "../sidepanel/report-tools";
import { comparableCapture, sourceLabel } from "../../services/scan/source";
import "../../assets/extension.css";
import "../../assets/workspace.css";
import "../../assets/scan.css";

const kinds: EnvironmentKind[] = ["local", "development", "testing", "uat", "staging", "production", "custom"];
const stamp = () => new Date().toISOString();
const field = (data: FormData, name: string) => String(data.get(name) ?? "").trim();
const reportTitle = (report: ExtensionReport) => `${new URL(report.finalUrl).hostname} · ${report.grade} · ${new Date(report.scannedAt).toLocaleString()}`;

function Workspace() {
  const [reports, setReports] = useState<ExtensionReport[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [baselines, setBaselines] = useState<Baseline[]>([]);
  const [comparisons, setComparisons] = useState<StoredComparison[]>([]);
  const [projectId, setProject] = useState("");
  const [reportId, setReport] = useState("");
  const [search, setSearch] = useState("");
  const [grade, setGrade] = useState("");
  const [source, setSource] = useState("");
  const [oldest, setOldest] = useState(false);
  const [selectedReports, setSelectedReports] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const project = projects.find(item => item.id === projectId);
  const report = reports.find(item => item.id === reportId);
  const scopedEnvironments = environments.filter(item => item.projectId === projectId);
  const scopedBaselines = baselines.filter(item => item.projectId === projectId && item.status !== "archived");

  async function refresh() {
    const [nextReports, nextProjects, nextEnvironments, nextBaselines, nextComparisons] = await Promise.all([
      listEntities("reports"), listEntities("projects"), listEntities("environments"), listEntities("baselines"), listEntities("comparisons"),
    ]);
    setReports(nextReports); setProjects(nextProjects); setEnvironments(nextEnvironments);
    setBaselines(nextBaselines); setComparisons(nextComparisons);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh().catch(() => setError("Local storage is unavailable.")).finally(() => setBusy(false)), 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function run(work: () => Promise<string | void>) {
    setBusy(true); setError(""); setNotice("");
    try { const message = await work(); await refresh(); if (message) setNotice(message); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "The local operation failed."); }
    finally { setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>, action: (data: FormData) => Promise<string | void>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(() => action(data));
  }

  async function saveProject(data: FormData) {
    const origins = [...new Set(field(data, "origins").split(/\s+/).filter(Boolean).map((value) => {
      const origin = safeOrigin(value);
      if (origin === "https://redacted.invalid") throw new Error("Enter valid HTTP or HTTPS origins.");
      return origin;
    }))];
    if (environments.some(item => item.projectId === projectId && item.origin && !origins.includes(item.origin)) ||
      reports.some(item => item.projectId === projectId && !origins.includes(item.finalUrl))) throw new Error("An existing environment or report uses an origin you removed.");
    const id = project?.id ?? crypto.randomUUID();
    await putEntity("projects", { ...project, id, name: field(data, "name"), description: field(data, "description"), origins, createdAt: project?.createdAt ?? stamp(), updatedAt: stamp() });
    setProject(id);
    return "Project saved.";
  }

  async function saveEnvironment(data: FormData, existing?: Environment) {
    if (!project) return;
    const origin = field(data, "origin");
    if (!project.origins.includes(origin)) throw new Error("Select an approved project origin.");
    if (existing && reports.some(item => item.environmentId === existing.id && item.finalUrl !== origin)) throw new Error("Reassign reports before changing this origin.");
    const kind = field(data, "kind") as EnvironmentKind;
    if (!kinds.includes(kind)) throw new Error("Invalid environment type.");
    await putEntity("environments", {
      id: existing?.id ?? crypto.randomUUID(), projectId, origin, kind, name: field(data, "name"),
      description: field(data, "description"), routeLabel: field(data, "route"), createdAt: existing?.createdAt ?? stamp(), updatedAt: stamp(),
    });
    return "Environment saved.";
  }

  async function assign(data: FormData) {
    if (!report) return;
    const environment = scopedEnvironments.find(item => item.id === field(data, "environment"));
    if (!environment || environment.origin !== report.finalUrl) throw new Error("The report must match the environment origin.");
    if (baselines.some(item => item.reportId === report.id)) throw new Error("This report is pinned by a baseline.");
    await saveReport({ ...report, projectId, environmentId: environment.id, routeLabel: field(data, "route"), release: field(data, "release") });
    return "Report assigned.";
  }

  async function createBaseline(data: FormData) {
    if (!report?.environmentId || report.projectId !== projectId || !report.routeLabel) throw new Error("Assign the report to this project and give it a route alias first.");
    const parent = scopedBaselines.find(item => item.id === field(data, "parent"));
    if (parent && (parent.environmentId !== report.environmentId || parent.routeLabel !== report.routeLabel)) throw new Error("Revision must use the same environment and route alias.");
    const id = crypto.randomUUID();
    const familyId = parent?.familyId ?? parent?.id ?? id;
    const revision = Math.max(0, ...baselines.filter(item => (item.familyId ?? item.id) === familyId).map(item => item.revision)) + 1;
    await putEntity("baselines", { id, familyId, revision, name: field(data, "name"), description: field(data, "description"),
      revisionReason: field(data, "reason"), projectId, environmentId: report.environmentId, routeLabel: report.routeLabel,
      reportId: report.id, createdAt: stamp(), status: "draft" });
    return "Draft baseline saved. Approve it before using it as the current baseline.";
  }

  async function compare(data: FormData) {
    if (!report) return;
    const selected = baselines.find(item => item.id === field(data, "baseline"));
    const previous = reports.find(item => item.id === (selected?.reportId ?? field(data, "previous")));
    if (!previous || previous.id === report.id) throw new Error("Choose two different reports.");
    if (!comparableCapture(previous, report)) throw new Error("These reports have different scan sources, coverage, response types or route identities.");
    const result = compareReports(previous, report);
    const timestamp = stamp();
    for (const finding of result.findings) {
      if (!["confirmed-regression", "potential-regression"].includes(finding.classification)) continue;
      const accepted = project?.acceptedDifferences?.find(item => item.ruleId === finding.id &&
        item.environmentId === report.environmentId && item.routeLabel === report.routeLabel &&
        (!item.expiresAt || item.expiresAt > timestamp));
      if (accepted) { finding.classification = "accepted-difference"; finding.evidence = accepted.reason; }
    }
    if (result.findings.some(item => item.classification === "accepted-difference") &&
      !result.findings.some(item => ["confirmed-regression", "potential-regression"].includes(item.classification))) result.classification = "accepted-difference";
    await putEntity("comparisons", { ...result, id: crypto.randomUUID(), baselineReportId: previous.id, currentReportId: report.id,
      projectId: report.projectId, environmentId: report.environmentId, createdAt: timestamp });
    return `Comparison saved: ${result.classification}.`;
  }

  async function deleteReport(item: ExtensionReport) {
    if (baselines.some(baseline => baseline.reportId === item.id)) throw new Error("Remove its baseline revisions before deleting this report.");
    if (!confirm("Delete this report and its comparisons?")) return;
    await deleteReports([item.id]);
  }

  async function deleteHistory(ids: string[]) {
    if (!ids.length || !confirm("Delete these reports and their comparisons? Baseline reports are kept.")) return;
    const count = await deleteReports(ids);
    setSelectedReports([]);
    return `Deleted ${count} report(s). Baseline reports were kept.`;
  }

  function exportComparison(item: StoredComparison) {
    const summary = { schemaVersion: 1, methodologyVersion: item.methodologyVersion, classification: item.classification,
      scoreDelta: item.scoreDelta, findings: item.findings.map(finding => ({
        id: finding.id, title: finding.title, classification: finding.classification,
        previousStatus: finding.previousStatus, currentStatus: finding.currentStatus,
        previousEarned: finding.previousEarned, currentEarned: finding.currentEarned,
      })) };
    const href = URL.createObjectURL(new Blob([JSON.stringify(summary, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = href;
    link.download = "shieldcircle-comparison.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 1_000);
  }

  const visible = reports.filter(item => (!projectId || !item.projectId || item.projectId === projectId) &&
    (!grade || item.grade === grade) && (!source || sourceLabel(item.capture.source) === source) &&
    reportTitle(item).concat(item.routeLabel ?? "").toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (oldest ? 1 : -1) * a.scannedAt.localeCompare(b.scannedAt));

  return <main className="sc-shell sc-workspace">
    <header className="sc-product-header"><span className="sc-brand-mark" aria-hidden="true" /><div><strong>Shield<span>Circle</span></strong><small>Local workspace</small></div></header>
    <nav className="sc-workspace-nav" aria-label="Workspace"><a href="#reports">Reports</a><a href="#projects">Projects</a><a href="#baselines">Baselines</a><a href="#comparisons">Comparisons</a><a href="#policies">Policies</a><a href="options.html">Settings</a></nav>
    <dl className="sc-workspace-metrics">
      <div><dt>Saved reports</dt><dd>{reports.length}</dd></div>
      <div><dt>Projects</dt><dd>{projects.length}</dd></div>
      <div><dt>Approved baselines</dt><dd>{baselines.filter(item => !item.status || item.status === "approved").length}</dd></div>
      <div><dt>Observed regressions</dt><dd>{comparisons.filter(item => item.classification === "confirmed-regression").length}</dd></div>
    </dl>
    {busy && <p role="status">Working…</p>}{notice && <p role="status">{notice}</p>}{error && <p role="alert">{error}</p>}
    <section id="reports">
      <h1>Saved reports</h1>
      <label>Search <input value={search} onChange={event => setSearch(event.target.value)} /></label>
      <label>Grade <select value={grade} onChange={event => setGrade(event.target.value)}><option value="">Any grade</option>{["A+", "A", "B", "C", "D", "F"].map(item => <option key={item}>{item}</option>)}</select></label>
      <label>Scan source <select value={source} onChange={event => setSource(event.target.value)}><option value="">Any source</option>{["Quick Scan", "Live Page Audit", "Web scan", "Imported"].map(item => <option key={item}>{item}</option>)}</select></label>
      <label><input type="checkbox" checked={oldest} onChange={event => setOldest(event.target.checked)} /> Oldest first</label>
      <label className="sc-label">Import JSON report <input type="file" accept=".json,application/json" disabled={busy} onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void run(async () => { const imported = await importReportFile(file); await saveReport(imported); setReport(imported.id); return "Report imported."; });
      }} /></label>
      <div className="sc-actions">
        <button disabled={busy || !selectedReports.length} onClick={() => void run(() => deleteHistory(selectedReports))}>Delete selected</button>
        <button disabled={busy || !reports.length} onClick={() => void run(() => deleteHistory(reports.map(item => item.id)))}>Clear history</button>
      </div>
      <div className="sc-table">{visible.map(item => <article key={item.id}><label><input type="checkbox" checked={selectedReports.includes(item.id)}
        onChange={event => setSelectedReports(items => event.target.checked ? [...items, item.id] : items.filter(id => id !== item.id))} />
        {" "}{reportTitle(item)}<small>{sourceLabel(item.capture.source)}{item.routeLabel ? ` · ${item.routeLabel}` : ""}</small></label>
        <button onClick={() => setReport(item.id)}>View</button><button disabled={busy} onClick={() => void run(() => deleteReport(item))}>Delete</button></article>)}</div>
      {!visible.length && <p>No reports match the current filters.</p>}
      {report && <article className="sc-card">
        <h2>{reportTitle(report)}</h2>
        {report.findings.map(item => <details className="sc-finding" key={item.id}><summary>{item.title} · {item.status}</summary><p>{item.summary}</p><p>{item.recommendation}</p></details>)}
        {report.audit?.map(item => <p key={item.id}>{item.title} · {item.status} · {item.evidence}</p>)}
        <ReportTools key={report.id} report={report} />
        {project && <form key={report.id + project.id} onSubmit={event => submit(event, assign)}>
          <h3>Assign report</h3>
          <label>Environment <select required name="environment" defaultValue={report.environmentId ?? ""}><option value="">Choose environment</option>{scopedEnvironments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Route alias <input required maxLength={80} name="route" defaultValue={report.routeLabel} /></label>
          <label>Release <input maxLength={80} name="release" defaultValue={report.release} /></label><button disabled={busy}>Assign</button>
        </form>}
      </article>}
    </section>
    <section id="projects">
      <h2>Projects and environments</h2>
      <label>Current project <select value={projectId} onChange={event => setProject(event.target.value)}><option value="">All reports / new project</option>{projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <form key={projectId} className="sc-card" onSubmit={event => submit(event, saveProject)}>
        <label>Project name <input required maxLength={80} name="name" defaultValue={project?.name} /></label>
        <label>Description <input maxLength={300} name="description" defaultValue={project?.description} /></label>
        <label>Authorized origins <textarea name="origins" maxLength={2000} defaultValue={project?.origins.join("\n")} /></label>
        <button disabled={busy}>{project ? "Save project" : "Create project"}</button>
        {project && <button type="button" disabled={busy} onClick={() => void run(async () => {
          if (reports.some(item => item.projectId === projectId) || environments.some(item => item.projectId === projectId) ||
            baselines.some(item => item.projectId === projectId) || comparisons.some(item => item.projectId === projectId)) throw new Error("Delete or move this project's linked records first.");
          if (confirm("Delete this project and its policies?")) { await deleteEntity("projects", projectId); setProject(""); }
        })}>Delete project</button>}
      </form>
      {project && [undefined, ...scopedEnvironments].map(environment => <form key={environment?.id ?? project.id} className="sc-card" onSubmit={event => submit(event, (data) => saveEnvironment(data, environment))}>
        <h3>{environment ? environment.name : "New environment"}</h3>
        <label>Name <input required name="name" maxLength={80} defaultValue={environment?.name} /></label>
        <label>Type <select name="kind" defaultValue={environment?.kind}>{kinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
        <label>Origin <select required name="origin" defaultValue={environment?.origin}><option value="">Choose origin</option>{project.origins.map(origin => <option key={origin}>{origin}</option>)}</select></label>
        <label>Description <input name="description" maxLength={300} defaultValue={environment?.description} /></label>
        <label>Default route alias <input name="route" maxLength={80} defaultValue={environment?.routeLabel} /></label>
        <button disabled={busy}>{environment ? "Save environment" : "Create environment"}</button>
        {environment && <button type="button" disabled={busy} onClick={() => void run(async () => {
          if (reports.some(item => item.environmentId === environment.id) || baselines.some(item => item.environmentId === environment.id) ||
            project.policies?.some(item => item.environmentId === environment.id) || project.acceptedDifferences?.some(item => item.environmentId === environment.id)) throw new Error("Remove linked reports, baselines or policies first.");
          if (confirm("Delete this environment?")) await deleteEntity("environments", environment.id);
        })}>Delete environment</button>}
      </form>)}
    </section>
    <section id="baselines">
      <h2>Baselines and comparisons</h2>
      {report && project && <form className="sc-card" onSubmit={event => submit(event, createBaseline)}>
        <label>Baseline name <input required name="name" maxLength={80} /></label>
        <label>Description <input name="description" maxLength={300} /></label>
        <label>Revise <select name="parent"><option value="">New baseline</option>{scopedBaselines.map(item => <option key={item.id} value={item.id}>{item.name ?? item.description} · {item.revision}</option>)}</select></label>
        <label>Revision reason <input name="reason" maxLength={200} /></label>
        <button disabled={busy}>Create draft</button>
      </form>}
      {baselines.filter(item => item.projectId === projectId).map(item => <article className="sc-card" key={item.id}>
        <strong>{item.name ?? item.description} · Revision {item.revision}</strong><p>{item.status ?? "approved"} · {item.routeLabel}</p>
        {item.revisionReason && <p>{item.revisionReason}</p>}
        <div className="sc-actions">
          {item.status === "draft" && <button disabled={busy} onClick={() => void run(async () => {
            if (confirm("Approve this baseline revision?")) await putEntity("baselines", { ...item, status: "approved", approvedAt: stamp() });
          })}>Approve</button>}
          {item.status !== "archived" && <button disabled={busy} onClick={() => void run(() => putEntity("baselines", { ...item, status: "archived" }))}>Archive</button>}
          <button disabled={busy} onClick={() => void run(async () => { if (confirm("Delete this baseline revision?")) await deleteEntity("baselines", item.id); })}>Delete</button>
        </div>
      </article>)}
      {report && <form className="sc-card" onSubmit={event => submit(event, compare)}>
        <p>Current report: {reportTitle(report)}</p>
        <label>Approved baseline <select name="baseline"><option value="">Choose baseline</option>{scopedBaselines.filter(item => item.status !== "draft").map(item => <option key={item.id} value={item.id}>{item.name ?? item.description} · {item.revision}</option>)}</select></label>
        <label>Or use another report <select name="previous"><option value="">Choose prior report</option>{reports.filter(item => item.id !== report.id).map(item => <option key={item.id} value={item.id}>{reportTitle(item)}</option>)}</select></label>
        <button disabled={busy}>Compare</button>
      </form>}
      <h3 id="comparisons">Saved comparisons</h3>
      {comparisons.filter(item => !projectId || item.projectId === projectId).map(item => <details className="sc-card" key={item.id}>
        <summary>{item.classification} · Score delta {item.scoreDelta ?? "inconclusive"}</summary>
        {item.findings.map(finding => <article key={finding.id}><strong>{finding.title} · {finding.classification}</strong><p>{finding.evidence}</p>
          {finding.previousStatus && <p>{finding.previousStatus} ({finding.previousEarned} points) → {finding.currentStatus} ({finding.currentEarned} points)</p>}
          {(finding.baseline || finding.current) && <p>Before {finding.baseline ?? "unavailable"} · After {finding.current ?? "unavailable"}</p>}
          <p>{HEADER_RULES.find(rule => rule.id === finding.id)?.recommendation}</p></article>)}
        <button onClick={() => exportComparison(item)}>Download comparison</button>
        <button onClick={() => void run(() => deleteEntity("comparisons", item.id))}>Delete comparison</button>
      </details>)}
    </section>
    <section id="policies">
      <h2>Policy expectations</h2>
      {!project && <p>Choose a project to manage expectations.</p>}
      {project && [undefined, ...(project.policies ?? [])].map(policy => <form className="sc-card" key={policy?.id ?? project.id} onSubmit={event => submit(event, async data => {
        const type = field(data, "type");
        const ruleId = type === "hsts" ? "strict-transport-security" : field(data, "rule");
        const rule = HEADER_RULES.find(item => item.id === ruleId);
        if (!rule) throw new Error("Choose a valid rule.");
        const minimumEarnedRatio = Number(field(data, "threshold")) / 100;
        if (!Number.isFinite(minimumEarnedRatio) || minimumEarnedRatio < 0 || minimumEarnedRatio > 1) throw new Error("Invalid threshold.");
        const minimumHstsSeconds = Number(field(data, "hsts"));
        if (type === "hsts" && (!Number.isSafeInteger(minimumHstsSeconds) || minimumHstsSeconds < 1)) throw new Error("Enter a positive HSTS duration in seconds.");
        const replacement = { id: policy?.id ?? crypto.randomUUID(), title: field(data, "title"), ruleId,
          environmentId: field(data, "environment") || undefined,
          requirement: type === "hsts" ? "minimum-hsts-seconds" as const : type === "ratio" ? "minimum-earned-ratio" as const : "must-pass" as const,
          minimumEarnedRatio, minimumHstsSeconds, enabled: data.has("enabled"), createdAt: policy?.createdAt ?? stamp(), updatedAt: stamp() };
        await putEntity("projects", { ...project, updatedAt: stamp(), policies: [...(project.policies ?? []).filter(item => item.id !== replacement.id), replacement] });
      })}>
        <label>Expectation <input required name="title" maxLength={80} defaultValue={policy?.title} /></label>
        <label>Control <select name="rule" defaultValue={policy?.ruleId}>{HEADER_RULES.map(rule => <option key={rule.id} value={rule.id}>{rule.title}</option>)}</select></label>
        <label>Environment <select name="environment" defaultValue={policy?.environmentId}><option value="">Any</option>{scopedEnvironments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Requirement <select name="type" defaultValue={policy?.requirement === "minimum-hsts-seconds" ? "hsts" : policy?.requirement === "minimum-earned-ratio" ? "ratio" : "pass"}><option value="pass">Must pass</option><option value="ratio">Minimum earned percentage</option><option value="hsts">Minimum HSTS duration</option></select></label>
        <label>Minimum percent <input type="number" min="0" max="100" name="threshold" defaultValue={(policy?.minimumEarnedRatio ?? 1) * 100} /></label>
        <label>Minimum HSTS seconds <input type="number" min="1" name="hsts" defaultValue={policy?.minimumHstsSeconds ?? 31_536_000} /></label>
        <label><input type="checkbox" name="enabled" defaultChecked={policy?.enabled ?? true} /> Enabled</label>
        <button disabled={busy}>{policy ? "Save expectation" : "Add expectation"}</button>
        {policy && <button type="button" disabled={busy} onClick={() => void run(() => putEntity("projects", { ...project, policies: project.policies?.filter(item => item.id !== policy.id) }))}>Delete expectation</button>}
      </form>)}
      {report && report.projectId === projectId && project && evaluateExpectations(report, (project.policies ?? []).filter(item => !item.environmentId || item.environmentId === report.environmentId))
        .map(item => <p key={item.id}><strong>{item.title} · {item.status}</strong> · {item.evidence}</p>)}
      {project && report?.projectId === project.id && report.environmentId && report.routeLabel && <form className="sc-card" onSubmit={event => submit(event, async data => {
        const ruleId = field(data, "rule");
        const expires = field(data, "expiry");
        if (!HEADER_RULES.some(item => item.id === ruleId)) throw new Error("Invalid rule.");
        await putEntity("projects", { ...project, acceptedDifferences: [...(project.acceptedDifferences ?? []), {
          ruleId, environmentId: report.environmentId!, routeLabel: report.routeLabel!, reason: field(data, "reason"),
          createdAt: stamp(), expiresAt: expires ? new Date(expires).toISOString() : undefined,
        }] });
      })}>
        <h3>Accept a difference for {report.routeLabel}</h3>
        <label>Control <select name="rule">{HEADER_RULES.map(rule => <option key={rule.id} value={rule.id}>{rule.title}</option>)}</select></label>
        <label>Reason <input required name="reason" maxLength={200} /></label>
        <label>Expiry <input type="date" name="expiry" /></label><button disabled={busy}>Save accepted difference</button>
      </form>}
      {project?.acceptedDifferences?.map((item, index) => <article key={item.createdAt + item.ruleId}>
        <p>{item.ruleId} · {item.routeLabel} · {item.reason}</p><button disabled={busy} onClick={() => void run(() => putEntity("projects", {
          ...project, acceptedDifferences: project.acceptedDifferences?.filter((_, position) => position !== index),
        }))}>Remove accepted difference</button>
      </article>)}
    </section>
    <button className="sc-secondary" disabled={busy} onClick={() => void run(async () => {
      if (confirm("Delete all local ShieldCircle data?")) { await clearAllEntities(); setProject(""); setReport(""); }
    })}>Delete all local data</button>
  </main>;
}
createRoot(document.getElementById("root")!).render(<Workspace />);
