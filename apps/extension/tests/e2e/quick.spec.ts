import { chromium, expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createServer } from "node:http";
import { cp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

test("Quick Scan runs in the worker without reloading or forwarding page data", async ({}, info) => {
  const host = "quick-fixture.example.com";
  const origin = `http://${host}`;
  const extensionPath = info.outputPath("fixture-extension");
  await cp(path.resolve(".output/chrome-mv3"), extensionPath, { recursive: true });
  const manifestPath = path.join(extensionPath, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await writeFile(manifestPath, JSON.stringify({ ...manifest, host_permissions: [`${origin}/*`] }));

  let mode: "ok" | "redirect" | "slow" = "ok";
  const requests: { url?: string; cookie?: string; referer?: string; authorization?: string }[] = [];
  const server = createServer((request, response) => {
    requests.push({ url: request.url, cookie: request.headers.cookie, referer: request.headers.referer, authorization: request.headers.authorization });
    if (request.url?.startsWith("/account")) {
      response.writeHead(200, { "Content-Type": "text/html", "Set-Cookie": "sid=fixture-secret; Path=/" });
      response.end("<html><title>Account fixture</title><body>Original document</body></html>");
      return;
    }
    if (mode === "slow") return;
    if (mode === "redirect") { response.writeHead(302, { Location: "/private-redirect" }).end(); return; }
    response.writeHead(200, { "Content-Type": "text/html", "Content-Security-Policy": "script-src 'nonce-fixture-nonce'",
      "X-Content-Type-Options": "nosniff", "Set-Cookie": "sid=response-secret; Path=/" });
    response.end("<html><title>Homepage</title></html>");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Fixture server did not start.");
  try {
    const context = await chromium.launchPersistentContext("", { channel: "chromium",
      args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`,
        `--host-resolver-rules=MAP ${host} 127.0.0.1:${address.port}`, "--no-proxy-server"],
    });
    try {
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
      const base = worker.url().replace(/\/[^/]+$/, "");
      const site = await context.newPage();
      await site.goto(`${origin}/account?token=fixture-query#fragment`);
      const workspace = await context.newPage();
      await workspace.goto(`${base}/workspace.html`);
      const id = await workspace.evaluate(async (origin) => {
        const tab = (await chrome.tabs.query({})).find(item => item.url?.startsWith(origin + "/account"));
        if (tab?.id === undefined) throw new Error("No fixture tab");
        await chrome.tabs.update(tab.id, { active: true });
        return tab.id;
      }, origin);
      const start = () => workspace.evaluate(({ id, origin }) => chrome.runtime.sendMessage({
        type: "SCAN_PREPARE", mode: "quick", origin, tabId: id,
      }), { id, origin });
      const status = () => workspace.evaluate(id => chrome.runtime.sendMessage({ type: "SCAN_STATUS", tabId: id }), id);
      const before = requests.filter(item => item.url?.startsWith("/account")).length;
      expect((await start()).ok).toBe(true);
      await expect.poll(async () => (await status()).state).toBe("completed");
      const result = await status();
      expect(result.report.capture.source).toBe("quick-scan");
      expect(result.report.finalUrl).toBe(origin);
      expect(JSON.stringify(result)).not.toMatch(/fixture-query|fixture-nonce|response-secret|fixture-secret/);
      expect(requests.filter(item => item.url === "/")).toEqual([{ url: "/", cookie: undefined, referer: undefined, authorization: undefined }]);
      expect(requests.filter(item => item.url?.startsWith("/account"))).toHaveLength(before);
      expect(site.url()).toContain("/account?token=fixture-query");

      const popup = await context.newPage();
      await popup.setViewportSize({ width: 376, height: 650 });
      // A directly opened popup document is a tab. Simulate the toolbar's
      // active-site binding while keeping the real extension worker and report.
      await popup.addInitScript((fixtureTab) => {
        const query = chrome.tabs.query.bind(chrome.tabs);
        Object.defineProperty(chrome.tabs, "query", { configurable: true, value: (filter: chrome.tabs.QueryInfo) =>
          filter.active && filter.currentWindow ? chrome.tabs.get(fixtureTab).then(tab => [tab]) : query(filter) });
      }, id);
      await popup.goto(`${base}/popup.html`);
      await site.bringToFront();
      await expect(popup.getByRole("button", { name: "View Full Report" })).toBeVisible();
      const axe = await new AxeBuilder({ page: popup }).analyze();
      expect(axe.violations.filter(item => item.impact === "serious" || item.impact === "critical").map(item => item.id)).toEqual([]);
      if (process.env.SHIELDCIRCLE_STORE_SCREENSHOT === "true") {
        await popup.locator(".sc-scan-popup").screenshot({ path: path.resolve(".output/store-popup.png"), animations: "disabled" });
      }
      await popup.close();
      await site.bringToFront();

      mode = "redirect";
      expect((await start()).ok).toBe(true);
      await expect.poll(async () => (await status()).code).toBe("REDIRECT_NOT_INSPECTABLE");
      expect(requests.some(item => item.url === "/private-redirect")).toBe(false);
      mode = "slow";
      expect((await start()).ok).toBe(true);
      await expect.poll(async () => (await status()).state).toBe("scanning");
      await workspace.evaluate(id => chrome.runtime.sendMessage({ type: "SCAN_CANCEL", tabId: id }), id);
      await expect.poll(async () => (await status()).state).toBe("cancelled");
      expect((await start()).ok).toBe(true);
      await expect.poll(async () => (await status()).code, { timeout: 19_000 }).toBe("TIMEOUT");
    } finally { await context.close(); }
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
