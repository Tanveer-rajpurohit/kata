import pg from "pg";
import { createApp } from "../../apps/api/src/app.js";
import { loadConfig } from "../../apps/api/src/config/index.js";

const UNREACHABLE_DATABASE_URL = "postgres://nobody:x@127.0.0.1:1/none";

// The pool is lazy, so routes that never query the DB work without Postgres.
export function buildTestApp() {
  const config = loadConfig({
    DATABASE_URL: UNREACHABLE_DATABASE_URL,
    JWT_SECRET: "x".repeat(32),
  });
  const pool = new pg.Pool({ connectionString: UNREACHABLE_DATABASE_URL });
  return { app: createApp({ config, pool }), pool };
}
