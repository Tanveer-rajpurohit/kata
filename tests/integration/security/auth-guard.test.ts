import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp, TEST_JWT_SECRET } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { bearer, insertEvent, registerAdmin, registerUser, type TestUser } from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";

const newEvent = {
  eventCode: "SEC-1",
  name: "x",
  venue: "y",
  category: "concert",
  startsAt: new Date(Date.now() + 86_400_000).toISOString(),
  ticketPricePaise: 100,
  capacity: 10,
};

describe("authentication and authorization guards", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });
  let user: TestUser;

  beforeEach(async () => {
    await truncateAll(pool);
    user = await registerUser(app);
  });
  afterAll(async () => {
    await pool.end();
  });

  // Every non-auth endpoint is protected, except the first page of upcoming
  // events (public teaser, see events-read.test.ts). A bad token is still a 401 there.
  it.each([
    ["GET", "/api/events/search"],
    ["GET", "/api/bookings/me"],
    ["POST", "/api/events/00000000-0000-4000-8000-000000000000/book"],
    ["POST", "/api/bookings/00000000-0000-4000-8000-000000000000/cancel"],
    ["POST", "/api/events"],
    ["GET", "/api/auth/me"],
  ])("should return 401 for %s %s without a token", async (method, path) => {
    const res = await request(app)[method.toLowerCase() as "get" | "post"](path);
    expectError(res, 401, "UNAUTHENTICATED");
  });

  it("should return 401 for a token signed with another secret", async () => {
    const forged = jwt.sign({ sub: user.id, role: "ADMIN", tv: 0 }, "y".repeat(32));
    expectError(await request(app).get("/api/events").set(bearer(forged)), 401, "UNAUTHENTICATED");
  });

  it("should return 401 for an expired token", async () => {
    const expired = jwt.sign({ sub: user.id, role: "USER", tv: 0, exp: Math.floor(Date.now() / 1000) - 10 }, TEST_JWT_SECRET);
    expectError(await request(app).get("/api/events").set(bearer(expired)), 401, "UNAUTHENTICATED");
  });

  it("should return 401 for an unsigned alg=none token", async () => {
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify({ sub: user.id, role: "ADMIN", tv: 0 })).toString("base64url");
    expectError(await request(app).get("/api/events").set(bearer(`${header}.${body}.`)), 401, "UNAUTHENTICATED");
  });

  it("should return 401 for a malformed Authorization header", async () => {
    const res = await request(app).get("/api/events").set("Authorization", `Token ${user.token}`);
    expectError(res, 401, "UNAUTHENTICATED");
  });

  it.each([
    ["POST", "/api/events", newEvent],
    ["PUT", "/api/events/00000000-0000-4000-8000-000000000000", { name: "x", version: 1 }],
    ["DELETE", "/api/events/00000000-0000-4000-8000-000000000000", undefined],
    ["POST", "/api/events/00000000-0000-4000-8000-000000000000/add-seats", { seats: 5 }],
  ])("should return 403 FORBIDDEN for a USER calling %s %s", async (method, path, body) => {
    const res = await request(app)
      [method.toLowerCase() as "post" | "put" | "delete"](path)
      .set(bearer(user.token))
      .send(body as object);
    expectError(res, 403, "FORBIDDEN");
  });

  it("should return 403 when a USER forges role ADMIN in a correctly signed token", async () => {
    // Admin routes re-read the role from the database, not from the token.
    const forged = jwt.sign({ sub: user.id, role: "ADMIN", tv: 0 }, TEST_JWT_SECRET);
    expectError(await request(app).post("/api/events").set(bearer(forged)).send(newEvent), 403, "FORBIDDEN");
  });

  it("should revoke admin access as soon as the admin is demoted", async () => {
    const admin = await registerAdmin(app, pool);
    await pool.query("UPDATE users SET role = 'USER', token_version = token_version + 1 WHERE id = $1", [admin.id]);
    const res = await request(app).post("/api/events").set(bearer(admin.token)).send(newEvent);
    expect([401, 403]).toContain(res.status);
  });

  it("should reject a token whose token_version is stale", async () => {
    await pool.query("UPDATE users SET token_version = token_version + 1 WHERE id = $1", [user.id]);
    expectError(await request(app).get("/api/auth/me").set(bearer(user.token)), 401, "UNAUTHENTICATED");
  });

  it("should give the same 401 message for an unknown email and a wrong password", async () => {
    await insertEvent(pool, user.id);
    const unknown = await request(app).post("/api/auth/login").send({ email: "nobody@example.com", password: "whatever-123" });
    const wrong = await request(app).post("/api/auth/login").send({ email: user.email, password: "wrong-password-1" });

    expectError(unknown, 401, "INVALID_CREDENTIALS");
    expectError(wrong, 401, "INVALID_CREDENTIALS");
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
  });
});
