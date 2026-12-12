import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { FakeClock, MINUTE } from "../../support/fake-clock.js";
import { registerUser } from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";
import { CapturingMailer } from "../../support/mailer.js";

const password = "correct-horse-battery";

// Layered limits (memory store here, Redis in production):
//   register: 5 accounts created per IP per hour, 20 attempts per IP per hour
//   login:    5 attempts per IP per minute, 5 failures per email+IP per 15 min,
//             20 failures per email per 15 min from any IP
//   forgot:   3 per email per hour, 10 per IP per hour
describe("auth abuse limits", () => {
  const pool = createTestPool();
  const clock = new FakeClock(new Date());

  const app = (options: { trustProxy?: boolean; mailer?: CapturingMailer } = {}) =>
    buildTestApp({ pool, clock, rateLimits: true, ...options }).app;
  const login = (a: ReturnType<typeof app>, email: string, pw: string, ip?: string) => {
    const req = request(a).post("/api/auth/login").send({ email, password: pw });
    return ip ? req.set("X-Forwarded-For", ip) : req;
  };

  beforeEach(async () => {
    clock.set(new Date());
    await truncateAll(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it("should lock an email on one IP after 5 wrong passwords, even for the right password", async () => {
    const a = app();
    const user = await registerUser(a);
    for (let i = 0; i < 5; i++) await login(a, user.email, "wrong-password-1");
    clock.advance(MINUTE + 1000); // per-IP window over, per-account window not

    expectError(await login(a, user.email, password), 429, "RATE_LIMITED");
  });

  it("should unlock the email after 15 minutes", async () => {
    const a = app();
    const user = await registerUser(a);
    for (let i = 0; i < 5; i++) await login(a, user.email, "wrong-password-1");
    clock.advance(15 * MINUTE + 1000);

    expect((await login(a, user.email, password)).status).toBe(200);
  });

  it("should reset the failure count after a successful login", async () => {
    const a = app();
    const user = await registerUser(a);
    for (let i = 0; i < 4; i++) await login(a, user.email, "wrong-password-1");
    await login(a, user.email, password);
    clock.advance(MINUTE + 1000);

    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push((await login(a, user.email, "wrong-password-1")).status);
    expect(statuses).toEqual([401, 401, 401, 401]);
  });

  // An attacker failing on the victim's email must not lock the victim out everywhere.
  it("should not lock the same email from a different IP after 5 failures", async () => {
    const a = app({ trustProxy: true });
    const user = await registerUser(a);
    for (let i = 0; i < 5; i++) await login(a, user.email, "wrong-password-1", "203.0.113.7");

    expect((await login(a, user.email, password, "198.51.100.9")).status).toBe(200);
  });

  it("should lock an email after 20 failures spread across many IPs", async () => {
    const a = app({ trustProxy: true });
    const user = await registerUser(a);
    for (let i = 0; i < 20; i++) await login(a, user.email, "wrong-password-1", `203.0.113.${i}`);

    expectError(await login(a, user.email, password, "198.51.100.9"), 429, "RATE_LIMITED");
  });

  it("should ignore a spoofed X-Forwarded-For when no proxy is trusted", async () => {
    const a = app();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await login(a, "a@example.com", "wrong-password-1", `10.0.0.${i}`)).status);
    }
    expect(statuses.at(-1)).toBe(429);
  });

  it("should report the real time left in Retry-After, not the whole window", async () => {
    const a = app();
    for (let i = 0; i < 5; i++) await login(a, `u${i}@example.com`, "wrong-password-1");
    clock.advance(40_000);

    const res = await login(a, "x@example.com", "wrong-password-1");
    const retryAfter = Number(res.headers["retry-after"]);
    expect(retryAfter).toBeGreaterThanOrEqual(19);
    expect(retryAfter).toBeLessThanOrEqual(21);
  });

  it("should allow 5 new accounts per IP per hour and refuse the 6th", async () => {
    const a = app();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await request(a)
        .post("/api/auth/register")
        .send({ name: "x", email: `r${i}@example.com`, password });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);
  });

  it("should not spend the account quota on failed sign-ups", async () => {
    const a = app();
    for (let i = 0; i < 4; i++) {
      await request(a).post("/api/auth/register").send({ name: "x", email: "bad", password });
    }
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      statuses.push(
        (await request(a).post("/api/auth/register").send({ name: "x", email: `ok${i}@example.com`, password })).status,
      );
    }
    expect(statuses).toEqual([201, 201, 201, 201, 201]);
  });

  it("should allow new accounts again after the hour", async () => {
    const a = app();
    for (let i = 0; i < 5; i++) {
      await request(a).post("/api/auth/register").send({ name: "x", email: `h${i}@example.com`, password });
    }
    clock.advance(60 * MINUTE + 1000);
    const res = await request(a).post("/api/auth/register").send({ name: "x", email: "late@example.com", password });
    expect(res.status).toBe(201);
  });

  it("should refuse the 4th reset email for one address within an hour", async () => {
    const mailer = new CapturingMailer();
    const a = app({ mailer });
    const user = await registerUser(a);
    const forgot = () => request(a).post("/api/auth/forgot-password").send({ email: user.email });

    for (let i = 0; i < 3; i++) await forgot();
    expectError(await forgot(), 429, "RATE_LIMITED");
    expect(mailer.sent).toHaveLength(3);
  });
});
