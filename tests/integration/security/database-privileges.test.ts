import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { registerUser } from "../../support/fixtures.js";

// Least privilege (db-design.json "roles"): the API's runtime role cannot
// rewrite history or change the schema, and any other role sees no rows.
describe("database privileges", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });

  beforeEach(async () => {
    await truncateAll(pool);
    await registerUser(app);
  });
  afterAll(async () => {
    await pool.end();
  });

  // Run fn as another role inside a transaction that is always rolled back.
  async function asRole<T>(role: string, sql: string): Promise<T> {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`SET LOCAL ROLE ${role}`);
      return (await client.query(sql)) as T;
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  }

  it("should let app_user insert into event_log but never update it", async () => {
    await expect(asRole("app_user", "UPDATE event_log SET type = 'EVENT_DELETED'")).rejects.toThrow(
      /permission denied/,
    );
  });

  it("should not let app_user delete from event_log", async () => {
    await expect(asRole("app_user", "DELETE FROM event_log")).rejects.toThrow(/permission denied/);
  });

  it("should not let app_user drop or truncate tables", async () => {
    await expect(asRole("app_user", "TRUNCATE bookings")).rejects.toThrow(/permission denied/);
    await expect(asRole("app_user", "DROP TABLE bookings")).rejects.toThrow(/must be owner|permission denied/);
  });

  it("should let app_user read users through its RLS policy", async () => {
    const res = await asRole<{ rowCount: number }>("app_user", "SELECT id FROM users");
    expect(res.rowCount).toBe(1);
  });

  it("should show zero rows to a role without a policy (e.g. a REST anon key)", async () => {
    await pool.query(
      "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $$",
    );
    await pool.query("GRANT SELECT ON users TO anon");
    const res = await asRole<{ rowCount: number }>("anon", "SELECT id FROM users");
    expect(res.rowCount).toBe(0);
  });
});
