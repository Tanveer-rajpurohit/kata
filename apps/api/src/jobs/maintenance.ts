import type { Pool } from "@repo/db";

const DAY_MS = 24 * 60 * 60_000;
// A client may retry with the same Idempotency-Key for this long.
const IDEMPOTENCY_RETENTION_MS = DAY_MS;
// Expired tokens are kept a day for debugging "why was I logged out".
const EXPIRED_TOKEN_RETENTION_MS = DAY_MS;

/** Housekeeping, run with the hold sweeper. Each DELETE uses a created_at/expires_at index. */
export async function purgeStaleRows(pool: Pool, now: Date): Promise<void> {
  await pool.query("DELETE FROM idempotency_keys WHERE created_at < $1", [
    new Date(now.getTime() - IDEMPOTENCY_RETENTION_MS),
  ]);
  const tokenCutoff = new Date(now.getTime() - EXPIRED_TOKEN_RETENTION_MS);
  await pool.query("DELETE FROM refresh_tokens WHERE expires_at < $1", [tokenCutoff]);
  await pool.query("DELETE FROM password_reset_tokens WHERE expires_at < $1", [tokenCutoff]);
}
