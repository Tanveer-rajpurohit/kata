import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Test files live outside apps/api, so bare imports of api deps would not
// resolve from tests/. Point them at the api package's node_modules.
const apiModule = (name: string) =>
  fileURLToPath(new URL(`./apps/api/node_modules/${name}`, import.meta.url));

// One root config so every test type runs from the repo root:
//   pnpm test:unit | test:integration | (e2e runs via Playwright)
export default defineConfig({
  resolve: {
    alias: {
      "@repo/db": apiModule("@repo/db"),
      supertest: apiModule("supertest"),
      express: apiModule("express"),
      "@testcontainers/postgresql": apiModule("@testcontainers/postgresql"),
      bcrypt: apiModule("bcrypt"),
      jsonwebtoken: apiModule("jsonwebtoken"),
      ioredis: apiModule("ioredis"),
      testcontainers: apiModule("testcontainers"),
      nodemailer: apiModule("nodemailer"),
    },
  },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    pool: "forks",
    // Integration files share one Postgres and truncate between tests, so files
    // must not run in parallel. Concurrency tests still race inside a file.
    fileParallelism: false,
    globalSetup: ["tests/support/global-setup.ts"],
  },
});
