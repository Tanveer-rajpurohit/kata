import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp, TEST_JWT_SECRET } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { bearer, registerUser } from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";

describe("POST /api/auth/login and GET /api/auth/me", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });
  const password = "correct-horse-battery";

  beforeEach(async () => {
    await truncateAll(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it("should return 200 with a token carrying sub, role and a 1 hour expiry", async () => {
    const user = await registerUser(app, { email: "asha@example.com" });

    const res = await request(app).post("/api/auth/login").send({ email: "asha@example.com", password });

    const claims = jwt.verify(res.body.token, TEST_JWT_SECRET) as jwt.JwtPayload;
    expect({ status: res.status, sub: claims.sub, role: claims.role, ttl: claims.exp! - claims.iat! }).toEqual({
      status: 200,
      sub: user.id,
      role: "USER",
      ttl: 3600,
    });
  });

  it("should log in with the email in a different case", async () => {
    await registerUser(app, { email: "asha@example.com" });
    const res = await request(app).post("/api/auth/login").send({ email: "ASHA@example.com", password });
    expect(res.status).toBe(200);
  });

  it("should return the current user from /api/auth/me", async () => {
    const user = await registerUser(app);
    const res = await request(app).get("/api/auth/me").set(bearer(user.token));
    expect({ status: res.status, id: res.body.user.id, role: res.body.user.role }).toEqual({
      status: 200,
      id: user.id,
      role: "USER",
    });
  });

  it("should return 400 for a login body missing the password", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "asha@example.com" });
    expectError(res, 400, "VALIDATION_FAILED");
  });
});
