import { createPool, type Pool } from "@repo/db";
import { createApp } from "../../apps/api/src/app.js";
import { loadConfig } from "../../apps/api/src/config/index.js";
import type { FakeClock } from "./fake-clock.js";

const UNREACHABLE_DATABASE_URL = "postgres://nobody:x@127.0.0.1:1/none";
const UNREACHABLE_CONNECT_TIMEOUT_MS = 500;

export const TEST_JWT_SECRET = "x".repeat(32);

// Without a pool, a lazy unreachable one is used, so routes that never query
// the DB work without Postgres. Pass a FakeClock to control "now".
// Rate limits are off by default because fixtures register a user per test;
// rate-limit.test.ts turns them on.
export function buildTestApp(
  options: { pool?: Pool; clock?: FakeClock; rateLimits?: boolean } = {},
) {
  const config = loadConfig({
    DATABASE_URL: UNREACHABLE_DATABASE_URL,
    JWT_SECRET: TEST_JWT_SECRET,
  });
  const pool =
    options.pool ??
    createPool(UNREACHABLE_DATABASE_URL, {
      connectionTimeoutMillis: UNREACHABLE_CONNECT_TIMEOUT_MS,
    });
  return { app: createApp({
      config,
      pool,
      clock: options.clock,
      rateLimits: { enabled: options.rateLimits ?? false },
    }), pool };
}
