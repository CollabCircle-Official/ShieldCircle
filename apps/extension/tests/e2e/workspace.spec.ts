import { chromium, expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import path from "node:path";
import { createServer } from "node:http";
import { cp, readFile, writeFile } from "node:fs/promises";
import { evaluateHeaders } from "@shieldcircle/scanner-core";

test("loads the built extension and imports, reviews and clears a local report", async () => {
  const extensionPath = path.resolve(".output/chrome-mv3");
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    expect(await worker.evaluate(async () => (await chrome.permissions.getAll()).origins ?? [])).toEqual([]);
    const extension = new URL(worker.url()).origin;
    const base = worker.url().replace(/\/[^/]+$/, "");
    expect(extension === "null" || extension.startsWith("chrome-extension://")).toBe(true);
    const page = await context.newPage();
    await page.goto(`${base}/popup.html`);
    await expect(page.getByText("No supported website")).toBeVisible();
    await expect(page.getByRole("button", { name: "Scan Website" })).toHaveCount(0);
    await page.goto(`${base}/workspace.html`);
    await expect(page.getByRole("heading", { name: "Saved reports" })).toBeVisible();
    const url = "https://example.com/private-fixture?test=secret";
    const evaluated = evaluateHeaders(new Headers(), { url: new URL(url) });
    await page.getByLabel("Import JSON report").setInputFiles({
      name: "fixture.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({
        ...evaluated, methodologyVersion: "2.2", requestedUrl: url, finalUrl: url, statusCode: 200,
        scannedAt: "2026-12-23T10:00:00.000Z", redirectChain: [{ url, statusCode: 200 }],
      })),
    });
    await expect(page.getByText("Report imported.")).toBeVisible();
    await page.getByText("Export and preview").click();
    await expect(page.locator(".sc-preview")).toContainText("redacted.invalid");
    await expect(page.locator(".sc-preview")).not.toContainText("private-fixture");
    await page.getByLabel("Hide site identity and assignment").uncheck();
    await expect(page.locator(".sc-preview")).toContainText("example.com");
    await expect(page.locator(".sc-preview")).not.toContainText("private-fixture");
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.filter(item => item.impact === "serious" || item.impact === "critical")).toEqual([]);
    if (process.env.SHIELDCIRCLE_STORE_SCREENSHOT === "true") {
      await page.getByText("Export and preview").click();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.resolve(".output/store-workspace-1280x800.png"), animations: "disabled" });
    }
    await page.getByLabel("Project name").fill("Fixture project");
    await page.getByLabel("Authorized origins").fill("https://example.com");
    await page.getByRole("button", { name: "Create project" }).click();
    const newEnvironment = page.locator("form").filter({ has: page.getByRole("heading", { name: "New environment" }) });
    await newEnvironment.getByLabel("Name", { exact: true }).fill("Staging");
    await newEnvironment.locator('select[name="origin"]').selectOption("https://example.com");
    await newEnvironment.getByRole("button", { name: "Create environment" }).click();
    const assignment = page.locator("form").filter({ has: page.getByRole("heading", { name: "Assign report" }) });
    await assignment.locator('select[name="environment"]').selectOption({ label: "Staging" });
    await assignment.getByLabel("Route alias").fill("Fixture route");
    await assignment.getByRole("button", { name: "Assign", exact: true }).click();
    await expect(page.getByText("Report assigned.")).toBeVisible();
    await page.getByLabel("Baseline name").fill("First baseline");
    await page.getByRole("button", { name: "Create draft" }).click();
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByText("approved · Fixture route")).toBeVisible();
    await page.getByLabel("Expectation", { exact: true }).fill("CSP required");
    await page.getByRole("button", { name: "Add expectation" }).click();
    await expect(page.getByText("CSP required · fail")).toBeVisible();
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "Delete all local data" }).click();
    await expect(page.getByText("No reports match the current filters.")).toBeVisible();
    await page.goto(`${base}/options.html`);
    await expect(page.getByRole("heading", { name: "ShieldCircle settings" })).toBeVisible();
    await expect(page.getByLabel("History retention limit")).toHaveValue("100");
    await page.goto(`${base}/sidepanel.html`);
    await expect(page.getByRole("heading", { name: "Ready to review" })).toBeVisible();
  } finally {
    await context.close();
  }
});

test("captures a user-directed fixture navigation and binds DOM findings to its document", async ({}, info) => {
  // Provide test-only loopback access without using a native permission dialog.
  const extensionPath = info.outputPath("fixture-extension");
  await cp(path.resolve(".output/chrome-mv3"), extensionPath, { recursive: true });
  const manifestPath = path.join(extensionPath, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await writeFile(manifestPath, JSON.stringify({ ...manifest, host_permissions: ["http://127.0.0.1/*"] }));
  let navigations = 0;
  const server = createServer((request, response) => {
    if (request.url === "/start") { response.writeHead(302, { Location: "/report?token=fixture-secret" }).end(); return; }
    if (request.url?.startsWith("/report")) navigations++;
    response.writeHead(200, { "Content-Type": "text/html", "X-Content-Type-Options": "nosniff",
      "Set-Cookie": "session=cookie-secret; HttpOnly; SameSite=Lax" });
    response.end("<!doctype html><title>Fixture</title><iframe srcdoc='fixture'></iframe>");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Fixture server did not start.");
  const origin = `http://127.0.0.1:${address.port}`;
  try {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
    });
    try {
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
      const page = await context.newPage();
      const second = await context.newPage();
      const workspace = await context.newPage();
      await page.goto(`${origin}/ready`);
      await second.goto(`${origin}/other`);
      await workspace.goto(worker.url().replace(/\/[^/]+$/, "/workspace.html"));
      const tabId = await workspace.evaluate(async (url) => {
        const tab = (await chrome.tabs.query({})).find(item => item.url === url);
        if (tab?.id === undefined) throw new Error("Fixture tab missing.");
        await chrome.tabs.update(tab.id, { active: true });
        return tab.id;
      }, `${origin}/ready`);
      const start = () => workspace.evaluate(({ tabId, origin }) => chrome.runtime.sendMessage({
        type: "SCAN_PREPARE", tabId, origin, mode: "live",
      }), { tabId, origin });
      expect(await start()).toMatchObject({ ok: true });
      expect(await start()).toEqual({ ok: false, code: "BUSY" });
      expect(navigations).toBe(0);
      await second.goto(`${origin}/report?other=counter`);
      const stillArmed = await workspace.evaluate(id => chrome.runtime.sendMessage({ type: "CAPTURE_STATUS", tabId: id }), tabId);
      expect(stillArmed.session.state).toBe("armed");
      await page.goto(`${origin}/start`);
      const status = () => workspace.evaluate(id => chrome.runtime.sendMessage({ type: "CAPTURE_STATUS", tabId: id }), tabId);
      await expect.poll(async () => (await status()).session?.state).toBe("complete");
      const report = (await status()).session.report;
      expect(report.redirectChain.map((item: { statusCode: number }) => item.statusCode)).toEqual([302, 200]);
      expect(JSON.stringify(report)).not.toMatch(/fixture-secret|cookie-secret/);
      const dom = await workspace.evaluate(({ id, reportId }) => chrome.runtime.sendMessage({ type: "CAPTURE_DOM", tabId: id, reportId }), { id: tabId, reportId: report.id });
      expect(dom.ok, dom.error).toBe(true);
      expect(dom.report.audit).toEqual(expect.arrayContaining([expect.objectContaining({ id: "dom-frames", status: "review" })]));
      const saved = await workspace.evaluate(({ id, reportId }) => chrome.runtime.sendMessage({ type: "SAVE_REPORT", tabId: id, reportId }), { id: tabId, reportId: report.id });
      expect(saved).toEqual({ ok: true });
      await workspace.reload();
      await expect(workspace.getByRole("button", { name: "View", exact: true })).toBeVisible();
      await page.close();
      await expect.poll(async () => (await status()).session).toBeUndefined();
    } finally { await context.close(); }
  } finally { await new Promise<void>((resolve) => server.close(() => resolve())); }
});
