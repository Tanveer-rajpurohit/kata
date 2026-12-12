import { defineConfig, devices } from "@playwright/test";

// E2E drives the real Next app against the real API, Postgres, Redis and
// MinIO. Bring the stack up first (README "Run it locally"):
//   docker compose up -d && pnpm db:migrate
//   API with RATE_LIMITS=off (many sign-ups from one IP), web on :3001
// then `pnpm test:e2e`. global-setup creates the admin account.
const WEB_URL = process.env.E2E_WEB_URL ?? "http://localhost:3001";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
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
});
