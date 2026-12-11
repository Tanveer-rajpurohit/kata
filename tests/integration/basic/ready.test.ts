import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool } from "../../support/db.js";

describe("GET /ready", () => {
  const pools: { end: () => Promise<void> }[] = [];
  afterAll(async () => {
    await Promise.all(pools.map((pool) => pool.end()));
  });

  it("should return 200 ready when the database is reachable", async () => {
    const { app, pool } = buildTestApp({ pool: createTestPool() });
    pools.push(pool);

    const res = await request(app).get("/ready");

    expect({ status: res.status, body: res.body }).toEqual({
      status: 200,
      body: { status: "ready" },
    });
  });

  it("should return 503 DB_UNAVAILABLE when the database is unreachable", async () => {
    const { app, pool } = buildTestApp();
    pools.push(pool);

    const res = await request(app).get("/ready");

    expect({ status: res.status, code: res.body?.error?.code }).toEqual({
      status: 503,
      code: "DB_UNAVAILABLE",
    });
  });
});
