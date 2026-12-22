import type { Baseline, Environment, ExtensionReport, Project, StoredComparison, UserPreferences } from "@shieldcircle/contracts";

type EntityMap = { reports: ExtensionReport; projects: Project; environments: Environment; baselines: Baseline; comparisons: StoredComparison; preferences: UserPreferences };
type StoreName = keyof EntityMap;
const DB_NAME = "shieldcircle-local";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of ["reports", "projects", "environments", "baselines", "comparisons", "preferences"]) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Unable to open local ShieldCircle storage."));
  });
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
