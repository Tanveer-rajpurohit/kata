import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";

describe("GET /health", () => {
  const { app, pool } = buildTestApp();

  afterAll(async () => {
    await pool.end();
  });

  it("should return 200 with status ok", async () => {
    const response = await request(app).get("/health");

    expect({ status: response.status, body: response.body }).toEqual({
      status: 200,
      body: { status: "ok" },
    });
  });

  it("should never be cached, so a keep-alive ping always reaches the process", async () => {
    const response = await request(app).get("/health");

    expect(response.headers["cache-control"]).toBe("no-store");
  });
});
