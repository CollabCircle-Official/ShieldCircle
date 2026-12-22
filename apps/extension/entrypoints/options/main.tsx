import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { BRAND } from "@shieldcircle/brand";
import type { UserPreferences } from "@shieldcircle/contracts";
import { getPreferences, savePreferences } from "../../services/storage/settings";
import "../../assets/extension.css";

export default function Options() {
  const [preferences, setPreferences] = useState<UserPreferences>(); const [saved, setSaved] = useState(false);
  useEffect(() => { void getPreferences().then(setPreferences); }, []);
  if (!preferences) return <main className="sc-shell"><p>Loading settings…</p></main>;
  return <main className="sc-shell sc-workspace"><header><span className="sc-mark">◈</span><div><strong>{BRAND.name}</strong><small>Settings</small></div></header><h1>Privacy and storage</h1><label className="sc-label">History retention limit<input type="number" min="1" max="1000" value={preferences.retentionLimit} onChange={(event) => setPreferences({ ...preferences, retentionLimit: Math.min(1000, Math.max(1, Number(event.target.value) || 1)) })}/></label><label className="sc-check"><input type="checkbox" checked={preferences.privateExports} onChange={(event) => setPreferences({ ...preferences, privateExports: event.target.checked })}/> Sanitize exports by default</label><button className="sc-primary" onClick={() => void savePreferences(preferences).then(() => setSaved(true))}>{saved ? "Saved" : "Save settings"}</button><p className="sc-disclaimer">ShieldCircle does not read browsing history, credentials, clipboard contents, or cookie values. Capture is user initiated and saved reports remain local.</p></main>;
}
createRoot(document.getElementById("root")!).render(<Options />);
