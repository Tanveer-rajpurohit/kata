import pg from "pg";
import { inject } from "vitest";

// Pool against the shared Testcontainers Postgres started in global-setup.
export function createTestPool() {
  return new pg.Pool({ connectionString: inject("databaseUrl") });
}
