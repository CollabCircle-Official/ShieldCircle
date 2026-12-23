import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  timeout: 45_000,
  use: { actionTimeout: 7_000, navigationTimeout: 10_000 },
});
