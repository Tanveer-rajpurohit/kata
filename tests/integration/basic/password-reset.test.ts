import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { refreshCookie } from "../../support/cookies.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { FakeClock, MINUTE } from "../../support/fake-clock.js";
import { bearer, logTypes, registerUser } from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";
import { CapturingMailer } from "../../support/mailer.js";

const oldPassword = "correct-horse-battery";
const newPassword = "brand-new-passphrase";

describe("forgot and reset password", () => {
  const clock = new FakeClock(new Date());
  const mailer = new CapturingMailer();
  const { app, pool } = buildTestApp({ pool: createTestPool(), clock, mailer });

  const forgot = (email: string) => request(app).post("/api/auth/forgot-password").send({ email });
  const reset = (token: string, password = newPassword) =>
    request(app).post("/api/auth/reset-password").send({ token, password });
  const login = (email: string, password: string) =>
    request(app).post("/api/auth/login").send({ email, password });

  beforeEach(async () => {
    clock.set(new Date());
    mailer.sent.length = 0;
    await truncateAll(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it("should return 202 and mail a reset link for a known email", async () => {
    const user = await registerUser(app);
    const res = await forgot(user.email);

    expect(res.status).toBe(202);
    expect(mailer.lastTokenFor(user.email)).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  // No account enumeration: an unknown email gets the identical response.
  it("should return the same 202 body for an unknown email and send nothing", async () => {
    const user = await registerUser(app);
    const known = await forgot(user.email);
    const unknown = await forgot("nobody@example.com");

    expect({ status: unknown.status, body: unknown.body }).toEqual({ status: known.status, body: known.body });
    expect(mailer.sent.map((m) => m.to)).toEqual([user.email]);
  });

  it("should match the email case-insensitively", async () => {
    const user = await registerUser(app, { email: "asha@example.com" });
    await forgot("ASHA@Example.com");
    expect(mailer.lastTokenFor(user.email)).toBeTruthy();
  });

  it("should change the password: old one fails, new one works", async () => {
    const user = await registerUser(app);
    await forgot(user.email);

    const res = await reset(mailer.lastTokenFor(user.email));

    expect(res.status).toBe(200);
    expectError(await login(user.email, oldPassword), 401, "INVALID_CREDENTIALS");
    expect((await login(user.email, newPassword)).status).toBe(200);
  });

  it("should accept a reset token only once", async () => {
    const user = await registerUser(app);
    await forgot(user.email);
    const token = mailer.lastTokenFor(user.email);
    await reset(token);

    expectError(await reset(token, "another-passphrase"), 400, "INVALID_RESET_TOKEN");
  });

  it("should reject a reset token after 15 minutes", async () => {
    const user = await registerUser(app);
    await forgot(user.email);
    clock.advance(15 * MINUTE + 1000);

    expectError(await reset(mailer.lastTokenFor(user.email)), 400, "INVALID_RESET_TOKEN");
  });

  it("should invalidate an older link when a new one is requested", async () => {
    const user = await registerUser(app);
    await forgot(user.email);
    const first = mailer.lastTokenFor(user.email);
    await forgot(user.email);

    expectError(await reset(first), 400, "INVALID_RESET_TOKEN");
    expect((await reset(mailer.lastTokenFor(user.email))).status).toBe(200);
  });

  it("should reject an unknown token", async () => {
    expectError(await reset("A".repeat(43)), 400, "INVALID_RESET_TOKEN");
  });

  it("should sign out every session: old access and refresh tokens stop working", async () => {
    const user = await registerUser(app);
    const cookie = refreshCookie(await login(user.email, oldPassword));
    await forgot(user.email);
    await reset(mailer.lastTokenFor(user.email));

    expectError(await request(app).get("/api/auth/me").set(bearer(user.token)), 401, "UNAUTHENTICATED");
    expectError(await request(app).post("/api/auth/refresh").set("Cookie", cookie), 401, "UNAUTHENTICATED");
  });

  it("should return 400 VALIDATION_FAILED for a weak new password and keep the token usable", async () => {
    const user = await registerUser(app);
    await forgot(user.email);
    const token = mailer.lastTokenFor(user.email);

    expectError(await reset(token, "short"), 400, "VALIDATION_FAILED");
    expect((await reset(token)).status).toBe(200);
  });

  it("should store only a hash of the reset token", async () => {
    const user = await registerUser(app);
    await forgot(user.email);
    const { rows } = await pool.query("SELECT token_hash FROM password_reset_tokens");
    expect(rows.map((r) => r.token_hash)).not.toContain(mailer.lastTokenFor(user.email));
  });

  it("should write a PASSWORD_RESET log row without the password", async () => {
    const user = await registerUser(app);
    await forgot(user.email);
    await reset(mailer.lastTokenFor(user.email));

    const { rows } = await pool.query("SELECT payload::text AS p FROM event_log");
    expect(await logTypes(pool, user.id)).toEqual(["USER_REGISTERED", "PASSWORD_RESET"]);
    expect(rows.map((r) => r.p).join()).not.toContain(newPassword);
  });
});
