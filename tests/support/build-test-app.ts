import { createPool, type Pool } from "@repo/db";
import { createApp } from "../../apps/api/src/app.js";
import { loadConfig } from "../../apps/api/src/config/index.js";

const UNREACHABLE_DATABASE_URL = "postgres://nobody:x@127.0.0.1:1/none";
const UNREACHABLE_CONNECT_TIMEOUT_MS = 500;

// Without a pool, a lazy unreachable one is used, so routes that never query
// the DB work without Postgres.
export function buildTestApp(options: { pool?: Pool } = {}) {
  const config = loadConfig({
    DATABASE_URL: UNREACHABLE_DATABASE_URL,
    JWT_SECRET: "x".repeat(32),
  });
  const pool =
    options.pool ??
    createPool(UNREACHABLE_DATABASE_URL, {
      connectionTimeoutMillis: UNREACHABLE_CONNECT_TIMEOUT_MS,
    });
  return { app: createApp({ config, pool }), pool };
}
