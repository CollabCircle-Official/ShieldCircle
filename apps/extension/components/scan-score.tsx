import type { ExtensionReport } from "@shieldcircle/contracts";

export function ScanScore({ report }: { report: ExtensionReport }) {
  const totals = [
    { status: "pass", label: "Passed" },
    { status: "warn", label: "Warnings" },
    { status: "fail", label: "Failed" },
  ] as const;
  const tone = report.grade.startsWith("A") ? "good" : report.score >= 65 ? "review" : "poor";
  return <section className={`sc-grade-card sc-grade-${tone}`} aria-label="Security configuration score">
    <div className="sc-grade-ring" aria-label={`Grade ${report.grade}, ${report.score} of 100`}>
      <strong>{report.grade}</strong><span>{report.score} / 100</span>
    </div>
    <h2>{tone === "good" ? "Strong security configuration" : tone === "review" ? "Security configuration could improve" : "Security configuration needs review"}</h2>
    <p>Based on {report.total} evaluated security controls</p>
    <ul className="sc-grade-totals">
      {totals.map(({ status, label }) => <li className={`sc-grade-${status}`} key={status}>
        <strong>{report.findings.filter(item => item.status === status).length}</strong><span>{label}</span>
      </li>)}
    </ul>
  </section>;
}
