import type { Baseline, Environment, ExtensionReport, Project, StoredComparison, UserPreferences } from "@shieldcircle/contracts";
import { safeOrigin, safePolicyValue, sanitizeReport } from "../privacy";

type EntityMap = { reports: ExtensionReport; projects: Project; environments: Environment; baselines: Baseline; comparisons: StoredComparison; preferences: UserPreferences };
type StoreName = keyof EntityMap;
const DB_NAME = "shieldcircle-local";
const DB_VERSION = 2;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of ["reports", "projects", "environments", "baselines", "comparisons", "preferences"]) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
      const tx = request.transaction!;
      const migrate = (store: StoreName, transform: (value: never) => object) => {
        const cursorRequest = tx.objectStore(store).openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          try { cursor.update(transform(cursor.value as never)); } catch { tx.abort(); return; }
          cursor.continue();
        };
      };
      migrate("reports", (report: ExtensionReport) => sanitizeReport(report));
      migrate("projects", (project: Project) => ({ ...project, origins: project.origins.map((origin) => safeOrigin(origin)) }));
      migrate("comparisons", (comparison: StoredComparison) => ({
        ...comparison, findings: comparison.findings.map((finding) => ({
          ...finding, baseline: safePolicyValue(finding.id, finding.baseline ?? null),
          current: safePolicyValue(finding.id, finding.current ?? null),
        })),
      }));
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Unable to open local ShieldCircle storage."));
  });
}

/** A single transaction keeps report insertion, eviction, and comparison cleanup consistent. */
export async function saveReport(report?: ExtensionReport, preferences?: UserPreferences): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["reports", "baselines", "comparisons", "preferences"], "readwrite");
      const reports = tx.objectStore("reports");
      const settings = tx.objectStore("preferences");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Unable to update report history."));
      if (preferences) settings.put({ ...preferences, id: "preferences" });
      if (report) reports.put(sanitizeReport(report));
      const history = reports.getAll();
      const baselines = tx.objectStore("baselines").getAll();
      const comparisons = tx.objectStore("comparisons").getAll();
      const current = settings.get("preferences");
      current.onsuccess = () => {
        const limit = current.result?.retentionLimit ?? 100;
        const protectedIds = new Set<string>((baselines.result as Baseline[]).map((item) => item.reportId));
        if (report) protectedIds.add(report.id);
        const ordered = (history.result as ExtensionReport[]).sort((a, b) => a.scannedAt.localeCompare(b.scannedAt) || a.id.localeCompare(b.id));
        const evicted = new Set<string>();
        for (const item of ordered) {
          if (ordered.length - evicted.size <= limit) break;
          if (!protectedIds.has(item.id)) { reports.delete(item.id); evicted.add(item.id); }
        }
        for (const item of comparisons.result as StoredComparison[]) {
          if (evicted.has(item.baselineReportId) || evicted.has(item.currentReportId)) tx.objectStore("comparisons").delete(item.id);
        }
      };
    });
  } finally { db.close(); }
}

/** Remove selected unpinned reports and their comparisons in one transaction. */
export async function deleteReports(ids: string[]): Promise<number> {
  const db = await openDb();
  try {
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(["reports", "baselines", "comparisons"], "readwrite");
      const baselines = tx.objectStore("baselines").getAll();
      const comparisons = tx.objectStore("comparisons").getAll();
      let deleted = 0;
      tx.oncomplete = () => resolve(deleted);
      tx.onabort = () => reject(tx.error ?? new Error("Unable to delete reports."));
      comparisons.onsuccess = () => {
        const pinned = new Set<string>((baselines.result as Baseline[]).map((item) => item.reportId));
        const selected = new Set(ids.filter((id) => !pinned.has(id)));
        for (const id of selected) tx.objectStore("reports").delete(id);
        for (const item of comparisons.result as StoredComparison[]) {
          if (selected.has(item.baselineReportId) || selected.has(item.currentReportId)) tx.objectStore("comparisons").delete(item.id);
        }
        deleted = selected.size;
      };
    });
  } finally { db.close(); }
}

export async function putEntity<K extends StoreName>(store: K, value: EntityMap[K] & { id?: string }): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Unable to save local data."));
  });
  db.close();
}

export async function getEntity<K extends StoreName>(store: K, id: string): Promise<EntityMap[K] | undefined> {
  const db = await openDb();
  const value = await new Promise<EntityMap[K] | undefined>((resolve, reject) => {
    const request = db.transaction(store, "readonly").objectStore(store).get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Unable to read local data."));
  });
  db.close();
  return value;
}

export async function listEntities<K extends StoreName>(store: K): Promise<EntityMap[K][]> {
  const db = await openDb();
  const value = await new Promise<EntityMap[K][]>((resolve, reject) => {
    const request = db.transaction(store, "readonly").objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Unable to list local data."));
  });
  db.close();
  return value;
}

export async function deleteEntity(store: StoreName, id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Unable to delete local data."));
  });
  db.close();
}

export async function clearAllEntities(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["reports", "projects", "environments", "baselines", "comparisons", "preferences"], "readwrite");
    for (const name of ["reports", "projects", "environments", "baselines", "comparisons", "preferences"] as StoreName[]) tx.objectStore(name).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Unable to clear local data."));
  });
  db.close();
}
