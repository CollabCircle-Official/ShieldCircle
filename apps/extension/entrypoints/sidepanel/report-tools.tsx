import { useEffect, useState } from "react";
import type { ExtensionReport } from "@shieldcircle/contracts";
import { renderExport } from "../../services/export/report";
import { getPreferences } from "../../services/storage/settings";

const extensions = { json: "json", markdown: "md", text: "txt", html: "html" } as const;
const mimeTypes = { json: "application/json", markdown: "text/markdown", text: "text/plain", html: "text/html" } as const;

export function ReportTools({ report }: { report: ExtensionReport }) {
  const [format, setFormat] = useState<keyof typeof extensions>("json");
  const [privateExport, setPrivateExport] = useState(true);
  const [notice, setNotice] = useState("");
  useEffect(() => { void getPreferences().then((value) => setPrivateExport(value.privateExports)).catch(() => {}); }, []);
  const preview = renderExport(report, format, privateExport);
  function download() {
    const href = URL.createObjectURL(new Blob([preview], { type: mimeTypes[format] }));
    const link = document.createElement("a");
    link.href = href;
    link.download = `shieldcircle-report.${extensions[format]}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 1_000);
  }
  return <details className="sc-card">
    <summary>Export and preview</summary>
    <label className="sc-label">Format <select value={format} onChange={(event) => setFormat(event.target.value as typeof format)}>
      <option value="json">JSON</option><option value="markdown">Markdown</option><option value="text">Plain text</option><option value="html">Printable HTML</option>
    </select></label>
    <label className="sc-check"><input type="checkbox" checked={privateExport} onChange={(event) => setPrivateExport(event.target.checked)} /> Hide site identity and assignment</label>
    <pre className="sc-preview" tabIndex={0} aria-label="Export preview">{format === "html" ? renderExport(report, "text", privateExport) : preview}</pre>
    <div className="sc-actions">
      <button className="sc-secondary" onClick={download}>Download</button>
      <button className="sc-secondary" onClick={() => void navigator.clipboard.writeText(renderExport(report, "text", privateExport))
        .then(() => setNotice("Summary copied.")).catch(() => setNotice("Clipboard access unavailable."))}>Copy summary</button>
    </div>
    {format === "html" && <p>Open the downloaded HTML in your browser and choose Print to save a PDF.</p>}
    {notice && <p role="status">{notice}</p>}
  </details>;
}
