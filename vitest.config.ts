import { defineConfig } from "vitest/config";

// One root config so every test type runs from the repo root:
//   pnpm test:unit | test:integration | (e2e runs via Playwright)
export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    pool: "forks",
  },
});
