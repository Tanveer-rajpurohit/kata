import { createPool, type Pool } from "@repo/db";
import { inject } from "vitest";

// Pool against the shared Testcontainers Postgres started in global-setup.
export function createTestPool() {
  return createPool(inject("databaseUrl"));
}

export async function truncateAll(pool: Pool) {
  await pool.query(
    "TRUNCATE users, events, bookings, idempotency_keys, event_log, refresh_tokens, password_reset_tokens RESTART IDENTITY CASCADE",
  );
}
