import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";

const TEST_JWT_SECRET = "x".repeat(32);

describe("POST /api/auth/register", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });

  beforeEach(async () => {
    await truncateAll(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it("should create a USER with a bcrypt-hashed password and return 201 with user and token", async () => {
    const password = "correct-horse-battery";

    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Asha", email: "asha@example.com", password });

    const { rows } = await pool.query(
      "SELECT password_hash FROM users WHERE id = $1",
      [res.body?.user?.id],
    );
    const hash: string = rows[0]?.password_hash ?? "";
    const claims = jwt.verify(res.body.token, TEST_JWT_SECRET) as jwt.JwtPayload;

    expect({
      status: res.status,
      user: res.body.user,
      tokenSub: claims.sub,
      tokenRole: claims.role,
      isBcryptHash: /^\$2[aby]\$/.test(hash) && hash !== password,
      hashMatches: await bcrypt.compare(password, hash),
      leaksPassword: "password" in (res.body.user ?? {}) || "password_hash" in (res.body.user ?? {}) || "passwordHash" in (res.body.user ?? {}),
    }).toEqual({
      status: 201,
      user: expect.objectContaining({
        id: expect.anything(),
        name: "Asha",
        email: "asha@example.com",
        role: "USER",
      }),
      tokenSub: String(res.body.user.id),
      tokenRole: "USER",
      isBcryptHash: true,
      hashMatches: true,
      leaksPassword: false,
    });
  });

  it("should return 409 EMAIL_TAKEN when the email is already registered in a different case", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ name: "Asha", email: "asha@example.com", password: "correct-horse-battery" });

    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Asha Two", email: "Asha@Example.COM", password: "another-long-password" });

    const { rows } = await pool.query("SELECT count(*)::int AS n FROM users");

    expect({ status: res.status, code: res.body?.error?.code, userCount: rows[0].n }).toEqual({
      status: 409,
      code: "EMAIL_TAKEN",
      userCount: 1,
    });
  });
});
