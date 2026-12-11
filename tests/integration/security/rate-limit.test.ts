import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { bearer, insertEvent, registerUser } from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";

// Each test builds a fresh app so the in-memory limiter starts empty.
describe("rate limiting", () => {
  const pool = createTestPool();

  beforeEach(async () => {
    await truncateAll(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it("should return 429 RATE_LIMITED with Retry-After on the 6th login in a minute from one IP", async () => {
    const { app } = buildTestApp({ pool, rateLimits: true });
    const attempt = () => request(app).post("/api/auth/login").send({ email: "a@example.com", password: "wrong-password" });

    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await attempt()).status);
    const sixth = await attempt();

    expect(statuses).toEqual([401, 401, 401, 401, 401]);
    expectError(sixth, 429, "RATE_LIMITED");
    expect(Number(sixth.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("should limit registration attempts the same way", async () => {
    const { app } = buildTestApp({ pool, rateLimits: true });
    let last = 0;
    for (let i = 0; i < 6; i++) {
      last = (
        await request(app)
          .post("/api/auth/register")
          .send({ name: "x", email: `r${i}@example.com`, password: "correct-horse-battery" })
      ).status;
    }
    expect(last).toBe(429);
  });

  it("should limit booking to 20 requests per minute per user", async () => {
    const { app } = buildTestApp({ pool, rateLimits: true });
    const user = await registerUser(app);
    const event = await insertEvent(pool, user.id, { capacity: 1000, maxTicketsPerUser: 50 });
    const book = () => request(app).post(`/api/events/${event.id}/book`).set(bearer(user.token)).send({ tickets: 1 });

    for (let i = 0; i < 20; i++) await book();
    expectError(await book(), 429, "RATE_LIMITED");
  });
});
