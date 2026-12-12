import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { purgeStaleRows } from "../../../apps/api/src/jobs/maintenance.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { DAY, HOUR } from "../../support/fake-clock.js";

// Housekeeping so token and idempotency tables do not grow forever.
describe("purgeStaleRows", () => {
  const pool = createTestPool();
  const now = new Date("2030-06-01T00:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms);
  let userId: string;

  beforeEach(async () => {
    await truncateAll(pool);
    const { rows } = await pool.query(
      "INSERT INTO users (name, email, password_hash) VALUES ('M', 'm@example.com', 'x') RETURNING id",
    );
    userId = rows[0].id;
  });
  afterAll(async () => {
    await pool.end();
  });

  const count = async (table: string) => (await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

  it("should delete idempotency keys older than 24 hours and keep newer ones", async () => {
    for (const [key, age] of [["old-key-0001", 25 * HOUR], ["new-key-0001", 23 * HOUR]] as const) {
      await pool.query(
        "INSERT INTO idempotency_keys (user_id, key, endpoint, request_hash, created_at) VALUES ($1, $2, 'e', 'h', $3)",
        [userId, key, ago(age)],
      );
    }
    await purgeStaleRows(pool, now);
    const { rows } = await pool.query("SELECT key FROM idempotency_keys");
    expect(rows.map((r) => r.key)).toEqual(["new-key-0001"]);
  });

  it("should delete refresh tokens that expired more than a day ago and keep live ones", async () => {
    const insert = (hash: string, expiresAt: Date) =>
      pool.query(
        `INSERT INTO refresh_tokens (user_id, family_id, token_version, token_hash, expires_at, created_at)
         VALUES ($1, gen_random_uuid(), 0, $2, $3, $4)`,
        [userId, hash.padEnd(64, "0"), expiresAt, ago(10 * DAY)],
      );
    await insert("a", ago(2 * DAY));
    await insert("b", new Date(now.getTime() + DAY));
    await purgeStaleRows(pool, now);
    expect(await count("refresh_tokens")).toBe(1);
  });

  it("should delete reset tokens that expired more than a day ago", async () => {
    await pool.query(
      "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
      [userId, "c".padEnd(64, "0"), ago(2 * DAY)],
    );
    await purgeStaleRows(pool, now);
    expect(await count("password_reset_tokens")).toBe(0);
  });
});
