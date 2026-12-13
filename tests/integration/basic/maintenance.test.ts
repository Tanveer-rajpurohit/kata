import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { expectError } from "../../support/http.js";

// Serverless hosts have no long-lived process for the 30 s sweeper, so a
// scheduled job calls this route instead. Only the scheduler knows the secret.
const SECRET = "c".repeat(32);
const PATH = "/api/internal/maintenance";

describe("GET /api/internal/maintenance", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool(), cronSecret: SECRET });

  beforeEach(async () => {
    await truncateAll(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("should run the sweep when called with the cron secret", async () => {
    const response = await request(app).get(PATH).set("Authorization", `Bearer ${SECRET}`);

    expect({ status: response.status, body: response.body }).toEqual({ status: 200, body: { expiredHolds: 0 } });
  });

  it("should refuse a wrong secret", async () => {
    const response = await request(app).get(PATH).set("Authorization", "Bearer wrong");

    expectError(response, 401, "UNAUTHENTICATED");
  });

  it("should not exist when no secret is configured", async () => {
    const { app: openApp, pool: openPool } = buildTestApp();

    const response = await request(openApp).get(PATH).set("Authorization", `Bearer ${SECRET}`);

    expect(response.status).toBe(404);
    await openPool.end();
  });
});
