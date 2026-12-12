import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { refreshCookie, refreshSetCookie } from "../../support/cookies.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { DAY, FakeClock, MINUTE } from "../../support/fake-clock.js";
import { bearer, registerUser } from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";

const password = "correct-horse-battery";

// Access token: short-lived JWT in the body. Refresh token: opaque, httpOnly
// cookie scoped to /api/auth, rotated on every use, stored only as a hash.
describe("refresh tokens and logout", () => {
  const clock = new FakeClock(new Date());
  const { app, pool } = buildTestApp({ pool: createTestPool(), clock });

  const login = (email: string) => request(app).post("/api/auth/login").send({ email, password });
  const refresh = (cookie?: string) => {
    const req = request(app).post("/api/auth/refresh");
    return cookie ? req.set("Cookie", cookie) : req;
  };

  beforeEach(async () => {
    clock.set(new Date());
    await truncateAll(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it("should set an httpOnly, SameSite=Strict refresh cookie scoped to /api/auth on login", async () => {
    const user = await registerUser(app);
    const line = refreshSetCookie(await login(user.email)) ?? "";

    expect(line).toMatch(/HttpOnly/i);
    expect(line).toMatch(/SameSite=Strict/i);
    expect(line).toMatch(/Path=\/api\/auth/i);
    expect(line).toMatch(/Max-Age=604800/i);
  });

  it("should set the refresh cookie on register too", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Asha", email: "asha@example.com", password });
    expect(refreshSetCookie(res)).toBeDefined();
  });

  it("should issue a new access token and rotate the refresh cookie", async () => {
    const user = await registerUser(app);
    const cookie = refreshCookie(await login(user.email));

    const res = await refresh(cookie);
    const me = await request(app).get("/api/auth/me").set(bearer(res.body.token));

    expect(res.status).toBe(200);
    expect(refreshCookie(res)).not.toBe(cookie);
    expect(me.body.user.id).toBe(user.id);
  });

  it("should return 401 when no refresh cookie is sent", async () => {
    expectError(await refresh(), 401, "UNAUTHENTICATED");
  });

  it("should return 401 for an unknown refresh token", async () => {
    expectError(await refresh("refresh_token=not-a-real-token"), 401, "UNAUTHENTICATED");
  });

  // A rotated token showing up again means it was stolen: kill the whole family.
  it("should revoke the whole session when an already rotated token is reused", async () => {
    const user = await registerUser(app);
    const first = refreshCookie(await login(user.email));
    const second = refreshCookie(await refresh(first));

    const replay = await refresh(first);
    const afterReplay = await refresh(second);

    expectError(replay, 401, "UNAUTHENTICATED");
    expectError(afterReplay, 401, "UNAUTHENTICATED");
  });

  it("should let only one of two parallel refreshes with the same token win", async () => {
    const user = await registerUser(app);
    const cookie = refreshCookie(await login(user.email));

    const results = await Promise.all([refresh(cookie), refresh(cookie)]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
  });

  it("should keep other sessions alive when one is replayed", async () => {
    const user = await registerUser(app);
    const laptop = refreshCookie(await login(user.email));
    const phone = refreshCookie(await login(user.email));
    await refresh(laptop);
    await refresh(laptop);

    expect((await refresh(phone)).status).toBe(200);
  });

  it("should reject a refresh token after 7 days", async () => {
    const user = await registerUser(app);
    const cookie = refreshCookie(await login(user.email));
    clock.advance(7 * DAY + MINUTE);

    expectError(await refresh(cookie), 401, "UNAUTHENTICATED");
  });

  it("should store only a hash of the refresh token", async () => {
    const user = await registerUser(app);
    const raw = refreshCookie(await login(user.email)).split("=")[1]!;

    const { rows } = await pool.query("SELECT token_hash FROM refresh_tokens");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.map((r) => r.token_hash)).not.toContain(raw);
  });

  it("should return 401 from refresh after the user's token_version changes", async () => {
    const user = await registerUser(app);
    const cookie = refreshCookie(await login(user.email));
    await pool.query("UPDATE users SET token_version = token_version + 1 WHERE id = $1", [user.id]);

    expectError(await refresh(cookie), 401, "UNAUTHENTICATED");
  });

  it("should return 204, clear the cookie and kill the session on logout", async () => {
    const user = await registerUser(app);
    const cookie = refreshCookie(await login(user.email));

    const res = await request(app).post("/api/auth/logout").set("Cookie", cookie);

    expect(res.status).toBe(204);
    expect(refreshSetCookie(res)).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/i);
    expectError(await refresh(cookie), 401, "UNAUTHENTICATED");
  });

  it("should return 204 on logout without a cookie", async () => {
    expect((await request(app).post("/api/auth/logout")).status).toBe(204);
  });
});
