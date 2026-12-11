import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";

// The unique index on lower(email) decides, not a check-then-insert in code.
describe("concurrent registration with one email", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });

  beforeEach(async () => {
    await truncateAll(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it("should create exactly one account when 20 sign-ups race, the rest getting 409 EMAIL_TAKEN", async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        request(app)
          .post("/api/auth/register")
          .send({ name: "Racer", email: i % 2 ? "race@example.com" : "RACE@example.com", password: "correct-horse-battery" }),
      ),
    );

    const { rows } = await pool.query("SELECT count(*)::int AS n FROM users");
    expect({
      created: results.filter((r) => r.status === 201).length,
      taken: results.filter((r) => r.status === 409 && r.body.error.code === "EMAIL_TAKEN").length,
      users: rows[0].n,
    }).toEqual({ created: 1, taken: 19, users: 1 });
  });
});
