import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { bearer, insertEvent, registerUser, type TestUser } from "../../support/fixtures.js";
import { expectError, expectNoLeak } from "../../support/http.js";

describe("injection and hostile input", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });
  let user: TestUser;

  beforeAll(async () => {
    await truncateAll(pool);
    user = await registerUser(app);
    await insertEvent(pool, user.id, { name: "Rock Night" });
    await insertEvent(pool, user.id, { name: "Jazz Evening" });
  });
  afterAll(async () => {
    await pool.end();
  });

  const search = (q: string) =>
    request(app).get("/api/events/search").query({ q }).set(bearer(user.token));

  it.each([
    "'; DROP TABLE events; --",
    "' OR '1'='1",
    "rock' UNION SELECT password_hash FROM users --",
  ])("should treat %j as plain text: no match, no error, tables intact", async (q) => {
    const res = await search(q);
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM events");
    expect({ status: res.status, items: res.body.items, events: rows[0].n }).toEqual({ status: 200, items: [], events: 2 });
  });

  it("should treat % as a literal, not a wildcard that matches everything", async () => {
    const res = await search("%");
    expect(res.body.items).toEqual([]);
  });

  it("should treat _ as a literal", async () => {
    const res = await search("R_ck");
    expect(res.body.items).toEqual([]);
  });

  it("should return 400 for search text over 100 characters", async () => {
    expectError(await search("a".repeat(101)), 400, "VALIDATION_FAILED");
  });

  it("should return 413 for a body over 10 KB", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "x".repeat(11 * 1024), email: "big@example.com", password: "correct-horse-battery" });
    expect(res.status).toBe(413);
  });

  it("should return 400 for malformed JSON without echoing parser internals", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send('{"email": ');
    expectError(res, 400, "VALIDATION_FAILED");
    expectNoLeak(res);
  });

  it("should set security headers", async () => {
    const res = await request(app).get("/health");
    expect({
      nosniff: res.headers["x-content-type-options"],
      poweredBy: res.headers["x-powered-by"],
    }).toEqual({ nosniff: "nosniff", poweredBy: undefined });
  });
});
