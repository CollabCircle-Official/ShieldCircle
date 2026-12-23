import { beforeEach, describe, expect, it, vi } from "vitest";
import { createScanCoordinator } from "../services/scan/coordinator";
import { quickScan, type QuickResult } from "../services/scan/quick";

const fixture = vi.hoisted(() => ({
  records: new Map<string, unknown>(),
  grants: new Set<string>(),
  url: "https://example.com/account",
}));
vi.mock("wxt/browser", () => ({ browser: {
  storage: { session: {
    get: async (key: string | null) => key === null ? Object.fromEntries(fixture.records) : { [key]: fixture.records.get(key) },
    set: async (items: Record<string, unknown>) => { for (const [key, value] of Object.entries(items)) fixture.records.set(key, value); },
    remove: async (key: string) => { fixture.records.delete(key); },
  } },
  tabs: { get: async () => ({ active: true, url: fixture.url }) },
  permissions: { contains: async ({ origins }: { origins: string[] }) => origins.every(value => fixture.grants.has(value)) },
} }));
vi.mock("../services/scan/quick", async (original) => ({
  ...await original<typeof import("../services/scan/quick")>(),
  quickScan: vi.fn(),
}));

const origin = "https://example.com";
const pattern = `${origin}/*`;
const worker = () => createScanCoordinator(
  vi.fn(async () => true),
  vi.fn(async () => undefined),
  vi.fn(async () => false),
);
const failure: QuickResult = { state: "failed", code: "NETWORK_ERROR" };

beforeEach(() => {
  fixture.records.clear();
  fixture.grants.clear();
  fixture.url = `${origin}/account`;
  vi.mocked(quickScan).mockReset();
});

describe("worker permission coordination", () => {
  it("resumes an exact pending site grant after the popup and coordinator are replaced", async () => {
    const first = worker();
    await first.prepare(3, "quick", origin);
    expect(await first.status(3)).toMatchObject({ state: "awaiting-permission" });
    expect(quickScan).not.toHaveBeenCalled();
    const restarted = worker();
    fixture.grants.add("https://other.example.com/*");
    await restarted.granted(["https://other.example.com/*"]);
    expect(quickScan).not.toHaveBeenCalled();
    fixture.grants.add(pattern);
    vi.mocked(quickScan).mockResolvedValue(failure);
    await restarted.granted([pattern]);
    await restarted.granted([pattern]);
    expect(quickScan).toHaveBeenCalledTimes(1);
    expect(await restarted.status(3)).toMatchObject(failure);
  });

  it("does not fetch a stale target or resume a denied intent", async () => {
    const scans = worker();
    const pending = await scans.prepare(3, "quick", origin);
    await scans.permissionResult(3, pending.operationId!, false);
    expect(await scans.status(3)).toMatchObject({ state: "failed", code: "PERMISSION_DENIED" });
    await scans.prepare(3, "quick", origin);
    fixture.url = "https://other.example.com/";
    fixture.grants.add(pattern);
    await scans.granted([pattern]);
    expect(quickScan).not.toHaveBeenCalled();
  });

  it("aborts on permission revocation and does not publish a stale completion", async () => {
    const scans = worker();
    fixture.grants.add(pattern);
    let complete: (result: QuickResult) => void = () => undefined;
    vi.mocked(quickScan).mockImplementation(() => new Promise(resolve => { complete = resolve; }));
    await scans.prepare(3, "quick", origin);
    const signal = vi.mocked(quickScan).mock.calls[0]?.[1];
    expect(signal.aborted).toBe(false);
    fixture.grants.clear();
    await scans.revoked();
    expect(signal.aborted).toBe(true);
    complete(failure);
    expect(await scans.status(3)).toMatchObject({ state: "cancelled", code: "PERMISSION_REVOKED" });
  });

  it("reports an interrupted scan after worker restart without replaying it", async () => {
    const scans = worker();
    fixture.grants.add(pattern);
    let complete: (result: QuickResult) => void = () => undefined;
    vi.mocked(quickScan).mockImplementation(() => new Promise(resolve => { complete = resolve; }));
    await scans.prepare(3, "quick", origin);
    expect(await scans.status(3)).toMatchObject({ state: "scanning" });
    expect(await worker().status(3)).toMatchObject({ state: "failed", code: "WORKER_INTERRUPTED" });
    expect(quickScan).toHaveBeenCalledTimes(1);
    await scans.cancel(3, true);
    complete(failure);
  });
});
