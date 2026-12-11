import { defineConfig, devices } from "@playwright/test";

// E2E drives the real SPA against the real API and a real Postgres.
// Start both with `pnpm dev` (or let webServer do it in CI), then
// `pnpm test:e2e`. The API must be seeded with E2E_ADMIN_EMAIL / PASSWORD.
const WEB_URL = process.env.E2E_WEB_URL ?? "http://localhost:5173";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { outputFolder: "reports/e2e", open: "never" }]],
  use: {
    baseURL: WEB_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: process.env.E2E_NO_SERVER
    ? undefined
    : {
        command: "pnpm dev",
        url: WEB_URL,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
