import { createPool, type Pool } from "@repo/db";
import { createApp } from "../../apps/api/src/app.js";
import { loadConfig } from "../../apps/api/src/config/index.js";
import type { ReadinessChecks } from "../../apps/api/src/routes/health.routes.js";
import { MemoryRateLimitStore } from "../../apps/api/src/lib/rate-limit/memory-store.js";
import type { FakeClock } from "./fake-clock.js";
import type { ObjectStorage } from "../../apps/api/src/lib/storage/object-storage.js";
import { CapturingMailer } from "./mailer.js";

const UNREACHABLE_DATABASE_URL = "postgres://nobody:x@127.0.0.1:1/none";
const UNREACHABLE_CONNECT_TIMEOUT_MS = 500;

export const TEST_JWT_SECRET = "x".repeat(32);

// Without a pool, a lazy unreachable one is used, so routes that never query
// the DB work without Postgres. Pass a FakeClock to control "now".
// Rate limits are off by default because fixtures register a user per test;
// limit tests turn them on. Each app gets its own in-memory limiter store
// (driven by the same clock), so limits never leak between tests.
// trustProxy makes the app read the client IP from X-Forwarded-For.
export function buildTestApp(
  options: {
    pool?: Pool;
    clock?: FakeClock;
    rateLimits?: boolean;
    mailer?: CapturingMailer;
    trustProxy?: boolean;
    readinessChecks?: ReadinessChecks;
    storage?: ObjectStorage;
    cronSecret?: string;
  } = {},
) {
  const config = loadConfig({
    DATABASE_URL: UNREACHABLE_DATABASE_URL,
    JWT_SECRET: TEST_JWT_SECRET,
    TRUST_PROXY_HOPS: options.trustProxy ? "1" : "0",
    ...(options.cronSecret ? { CRON_SECRET: options.cronSecret } : {}),
  });
  const pool =
    options.pool ??
    createPool(UNREACHABLE_DATABASE_URL, {
      connectionTimeoutMillis: UNREACHABLE_CONNECT_TIMEOUT_MS,
    });
  const clock = options.clock;
  return {
    app: createApp({
      config,
      pool,
      clock,
      mailer: options.mailer ?? new CapturingMailer(),
      readinessChecks: options.readinessChecks,
      storage: options.storage,
      rateLimits: {
        enabled: options.rateLimits ?? false,
        store: new MemoryRateLimitStore(clock ?? { now: () => new Date() }),
      },
    }),
    pool,
  };
}
