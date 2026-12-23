import { browser } from "wxt/browser";
import { MAX_ACTIVE_QUICK, PERMISSION_TIMEOUT, QUICK_TIMEOUT, quickScan, type QuickResult, type ScanCode } from "./quick";
import { permissionPattern, scanOrigin, type ScanMode } from "./target";

const prefix = "scan-v1:";
const resultLifetime = 15 * 60_000;
type Target = { id: string; tabId: number; origin: string; mode: ScanMode; createdAt: number; expires: number };
export type ScanOperation = Target & (
  { state: "awaiting-permission" | "scanning" | "live-ready" } | QuickResult
);
type LiveStart = (tabId: number, origin: string) => Promise<boolean>;

export function createScanCoordinator(
  startLive: LiveStart,
  announce: (tabId: number) => Promise<void>,
  hasActiveLive: (tabId: number) => Promise<boolean>,
) {
  const storage = browser.storage.session;
  const running = new Map<number, AbortController>();
  let queue = Promise.resolve();
  function serialized<T>(work: () => Promise<T>): Promise<T> {
    const next = queue.then(work);
    queue = next.then(() => undefined, () => undefined);
    return next;
  }
  const key = (tabId: number) => prefix + tabId;
  const read = async (tabId: number) => (await storage.get(key(tabId)))[key(tabId)] as ScanOperation | undefined;
  async function write(op: ScanOperation) {
    await storage.set({ [key(op.tabId)]: op });
    await announce(op.tabId);
  }
  async function finish(op: ScanOperation, result: QuickResult) {
    if ((await read(op.tabId))?.id === op.id) await write({ ...op, ...result, expires: Date.now() + resultLifetime });
  }
  async function fail(op: ScanOperation, code: ScanCode) {
    await finish(op, { state: "failed", code });
  }

  async function resume(op: ScanOperation) {
    if (op.state !== "awaiting-permission") return;
    if (op.expires <= Date.now()) return fail(op, "SCAN_EXPIRED");
    const tab = await browser.tabs.get(op.tabId).catch(() => undefined);
    if (!tab?.active || scanOrigin(tab.url, op.mode) !== op.origin) return fail(op, "DOCUMENT_CHANGED");
    if (!await browser.permissions.contains({ origins: [permissionPattern(op.origin)] })) return;
    if (op.mode === "live") {
      if (await startLive(op.tabId, op.origin)) await write({ ...op, state: "live-ready", expires: Date.now() + resultLifetime });
      else await fail(op, "DOCUMENT_CHANGED");
      return;
    }
    if (running.size >= MAX_ACTIVE_QUICK) return fail(op, "BUSY");
    const controller = new AbortController();
    running.set(op.tabId, controller);
    try {
      await write({ ...op, state: "scanning", expires: Date.now() + QUICK_TIMEOUT });
    } catch (error) {
      running.delete(op.tabId);
      throw error;
    }
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(QUICK_TIMEOUT)]);
    void quickScan(op.origin, signal).then(result => serialized(async () => {
      if (running.get(op.tabId) !== controller) return;
      running.delete(op.tabId);
      await finish(op, result);
    })).catch(() => { running.delete(op.tabId); });
  }

  async function cancel(tabId: number, code: ScanCode, remove = false) {
    const op = await read(tabId);
    const controller = running.get(tabId);
    running.delete(tabId);
    controller?.abort();
    if (!op) return;
    if (remove) await storage.remove(key(tabId));
    else await finish(op, { state: "cancelled", code });
  }
  const list = async () => Object.entries(await storage.get(null))
    .filter(([name]) => name.startsWith(prefix)).map(([, value]) => value as ScanOperation);

  return {
    prepare: (tabId: number, mode: ScanMode, expectedOrigin: string) => serialized(async () => {
      const tab = await browser.tabs.get(tabId).catch(() => undefined);
      const origin = scanOrigin(tab?.url, mode);
      if (!tab?.active || !origin || origin !== expectedOrigin) return { ok: false, code: "UNSUPPORTED_PAGE" as const };
      const existing = await read(tabId);
      if (running.has(tabId) || (existing?.state === "awaiting-permission" && existing.expires > Date.now()) ||
        await hasActiveLive(tabId)) {
        return { ok: false, code: "BUSY" as const };
      }
      const createdAt = Date.now();
      const op: ScanOperation = { id: crypto.randomUUID(), tabId, mode, origin, state: "awaiting-permission", createdAt, expires: createdAt + PERMISSION_TIMEOUT };
      await write(op);
      await resume(op);
      return { ok: true, operationId: op.id };
    }),
    permissionResult: (tabId: number, id: string, granted: boolean) => serialized(async () => {
      const op = await read(tabId);
      if (op?.id !== id || op.state !== "awaiting-permission") return;
      if (granted) await resume(op);
      else await fail(op, "PERMISSION_DENIED");
    }),
    granted: (patterns: string[]) => serialized(async () => {
      for (const op of await list()) {
        if (op.state === "awaiting-permission" && patterns.includes(permissionPattern(op.origin))) await resume(op);
      }
    }),
    revoked: () => serialized(async () => {
      for (const op of await list()) {
        if (!await browser.permissions.contains({ origins: [permissionPattern(op.origin)] })) {
          await cancel(op.tabId, "PERMISSION_REVOKED");
        }
      }
    }),
    status: (tabId: number) => serialized(async () => {
      const op = await read(tabId);
      if (!op) return;
      const tab = await browser.tabs.get(tabId).catch(() => undefined);
      if (op.mode === "quick" && scanOrigin(tab?.url, op.mode) !== op.origin) {
        await cancel(tabId, "DOCUMENT_CHANGED", true);
        return;
      }
      if (op.state === "scanning" && !running.has(tabId)) {
        await fail(op, "WORKER_INTERRUPTED");
        return read(tabId);
      }
      if (op.expires <= Date.now() && op.state === "awaiting-permission") {
        await fail(op, "SCAN_EXPIRED");
        return read(tabId);
      }
      if (op.expires <= Date.now() && op.state !== "scanning") {
        await storage.remove(key(tabId));
        return;
      }
      return op;
    }),
    changed: (tabId: number, url: string) => serialized(async () => {
      const op = await read(tabId);
      if (op && op.state !== "live-ready" && scanOrigin(url, op.mode) !== op.origin) {
        await cancel(tabId, "DOCUMENT_CHANGED", true);
      }
    }),
    cancel: (tabId: number, remove = false) => serialized(() => cancel(tabId, "SCAN_CANCELLED", remove)),
    cleanup: () => serialized(async () => {
      for (const op of await list()) {
        if (op.expires <= Date.now() && op.state !== "scanning") await storage.remove(key(op.tabId));
      }
    }),
  };
}
