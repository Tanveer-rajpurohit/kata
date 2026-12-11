import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { expectError } from "../../support/http.js";

// Mass assignment: a client must never pick its own role.
describe("privilege escalation through registration", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });

  beforeEach(async () => {
    await truncateAll(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it.each([
    ["role", { role: "ADMIN" }],
    ["token_version", { token_version: 99 }],
    ["id", { id: "00000000-0000-4000-8000-000000000000" }],
  ])("should return 400 when the body sets %s and create no user", async (_field, extra) => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Mallory", email: "mallory@example.com", password: "correct-horse-battery", ...extra });

    const { rows } = await pool.query("SELECT count(*)::int AS n FROM users");
    expectError(res, 400, "VALIDATION_FAILED");
    expect(rows[0].n).toBe(0);
  });

  it("should never create an ADMIN through the API", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ name: "Mallory", email: "mallory@example.com", password: "correct-horse-battery" });
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM users WHERE role = 'ADMIN'");
    expect(rows[0].n).toBe(0);
  });
});
