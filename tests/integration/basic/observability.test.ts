import request from "supertest";
import { describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";

describe("request ids and readiness", () => {
  it("should give every response an X-Request-Id", async () => {
    const { app } = buildTestApp();
    const res = await request(app).get("/health");
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("should keep a well-formed incoming X-Request-Id so traces join up", async () => {
    const { app } = buildTestApp();
    const res = await request(app).get("/health").set("X-Request-Id", "edge-abc-123");
    expect(res.headers["x-request-id"]).toBe("edge-abc-123");
  });

  it("should replace an incoming X-Request-Id that could inject into logs", async () => {
    const { app } = buildTestApp();
    const res = await request(app).get("/health").set("X-Request-Id", "x\" level=admin ".repeat(20));
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("should report 503 from /ready when Redis is down, naming the failed check", async () => {
    const { app } = buildTestApp({
      readinessChecks: { database: async () => {}, redis: () => Promise.reject(new Error("ECONNREFUSED 10.0.0.5")) },
    });
    const res = await request(app).get("/ready");
    expect({ status: res.status, code: res.body.error.code, failed: res.body.error.details }).toEqual({
      status: 503,
      code: "NOT_READY",
      failed: ["redis"],
    });
    expect(JSON.stringify(res.body)).not.toContain("10.0.0.5");
  });
});
