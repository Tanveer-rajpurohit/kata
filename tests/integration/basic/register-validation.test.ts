import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { logTypes } from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";

describe("POST /api/auth/register validation and audit", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });

  beforeEach(async () => {
    await truncateAll(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it("should return 400 VALIDATION_FAILED with field details for a bad email and short password", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Asha", email: "nope", password: "short" });

    expectError(res, 400, "VALIDATION_FAILED");
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(["email", "password"]));
  });

  it("should write a USER_REGISTERED log row for the new user", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Asha", email: "asha@example.com", password: "correct-horse-battery" });

    expect(await logTypes(pool, res.body.user.id)).toEqual(["USER_REGISTERED"]);
  });

  it("should never put the password in the log payload", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ name: "Asha", email: "asha@example.com", password: "correct-horse-battery" });

    const { rows } = await pool.query("SELECT payload::text AS p FROM event_log");
    expect(rows[0].p).not.toContain("correct-horse-battery");
  });
});
