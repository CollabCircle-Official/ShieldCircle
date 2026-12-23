import { chromium, expect, test } from "@playwright/test";
import { collectObservations, evaluateHeaders } from "@shieldcircle/scanner-core";
import path from "node:path";

test("migrates legacy reports and keeps baseline references across concurrent imports and retention", async () => {
  const extensionPath = path.resolve(".output/chrome-mv3");
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const base = worker.url().replace(/\/[^/]+$/, "");
    const pinnedId = "821a8f55-d01d-4f34-ad55-26dfe241676a";
    const redactedUrl = "https://legacy.example";
    const url = `${redactedUrl}/legacy-private?token=fixture-secret`;
    const makeReport = (url: string, date: string) => {
      const headers = new Headers();
      const parsed = new URL(url);
      const assessment = evaluateHeaders(headers, { url: parsed });
      return {
        ...assessment,
        methodologyVersion: "2.2",
        requestedUrl: url,
        finalUrl: url,
        statusCode: 200,
        scannedAt: date,
        durationMs: 0,
        tls: null,
        passed: assessment.findings.filter(item => item.status === "pass").length,
        total: assessment.findings.length,
        observations: collectObservations(headers, parsed, [], null),
        redirectChain: [{ url, statusCode: 200 }],
      };
    };
    const scannedAt = "2026-01-01T00:00:00.000Z";
    const report = {
      ...makeReport(url, scannedAt),
      id: pinnedId,
      capture: { source: "browser-response", coverage: "complete", capturedAt: scannedAt },
    };
    await worker.evaluate(async (report) => {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("shieldcircle-local", 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          db.createObjectStore("reports", { keyPath: "id" }).put(report);
          db.createObjectStore("baselines", { keyPath: "id" }).put({
            id: "fixture-baseline", projectId: "fixture-project", environmentId: "fixture-environment",
            reportId: report.id, description: "Pinned fixture", createdAt: report.scannedAt, revision: 1,
          });
        };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => { request.result.close(); resolve(); };
      });
    }, report);

    const settings = await context.newPage();
    await settings.goto(`${base}/options.html`);
    await expect(settings.getByText("1 reports are saved.", { exact: false })).toBeVisible();
    await settings.getByLabel("History retention limit").fill("2");
    await settings.getByRole("button", { name: "Save settings" }).click();
    await expect(settings.getByText("Preferences saved.")).toBeVisible();

    const pages = await Promise.all([context.newPage(), context.newPage()]);
    await Promise.all(pages.map(async (page, index) => {
      await page.goto(`${base}/workspace.html`);
      const fixture = makeReport(`https://fixture-${index}.example`, `2026-02-0${index + 1}T00:00:00.000Z`);
      await page.getByLabel("Import JSON report").setInputFiles({
        name: "report.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(fixture)),
      });
      await expect(page.getByText("Report imported.")).toBeVisible();
    }));
    await settings.reload();
    await expect(settings.getByText("2 reports are saved.", { exact: false })).toBeVisible();

    const records = await worker.evaluate(async () => new Promise<{ version: number; reports: typeof report[] }>((resolve, reject) => {
      const request = indexedDB.open("shieldcircle-local");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const query = db.transaction("reports").objectStore("reports").getAll();
        query.onerror = () => { db.close(); reject(query.error); };
        query.onsuccess = () => { db.close(); resolve({ version: db.version, reports: query.result }); };
      };
    }));
    expect(records.version).toBe(2);
    expect(records.reports).toHaveLength(2);
    expect(records.reports.find(item => item.id === pinnedId)).toMatchObject({
      requestedUrl: redactedUrl, finalUrl: redactedUrl, capture: { source: "browser-response" },
    });
    expect(JSON.stringify(records)).not.toMatch(/legacy-private|fixture-secret/);
    settings.once("dialog", dialog => dialog.accept());
    await settings.getByRole("button", { name: "Clear history" }).click();
    await expect(settings.getByText("History cleared. Reports referenced by baselines were kept.")).toBeVisible();
    await expect(settings.getByText("1 reports are saved.", { exact: false })).toBeVisible();
  } finally {
    await context.close();
  }
});
