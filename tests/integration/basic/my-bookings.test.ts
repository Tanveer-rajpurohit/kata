import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { FakeClock, HOUR } from "../../support/fake-clock.js";
import { bearer, insertEvent, registerUser, type TestUser } from "../../support/fixtures.js";

describe("GET /api/bookings/me", () => {
  const clock = new FakeClock(new Date());
  const { app, pool } = buildTestApp({ pool: createTestPool(), clock });
  let user: TestUser;

  beforeEach(async () => {
    clock.set(new Date());
    await truncateAll(pool);
    user = await registerUser(app);
  });
  afterAll(async () => {
    await pool.end();
  });

  const book = (eventId: string, token = user.token) =>
    request(app).post(`/api/events/${eventId}/book`).set(bearer(token)).send({ tickets: 1 });
  const mine = () => request(app).get("/api/bookings/me").set(bearer(user.token));

  it("should list only my bookings, newest first, with event name and start time", async () => {
    const other = await registerUser(app);
    const first = await insertEvent(pool, user.id, { name: "First" });
    const second = await insertEvent(pool, user.id, { name: "Second" });
    await book(first.id);
    await book(second.id);
    await book(first.id, other.token);

    const res = await mine();

    expect(res.status).toBe(200);
    expect(res.body.items.map((b: { event: { name: string } }) => b.event.name)).toEqual(["Second", "First"]);
    expect(res.body.items[0].event.startsAt).toEqual(expect.any(String));
  });

  it("should mark canCancel true only for a confirmed booking more than 5 hours before its start", async () => {
    const soon = await insertEvent(pool, user.id, { name: "Soon", startsAt: new Date(clock.now().getTime() + HOUR) });
    const later = await insertEvent(pool, user.id, { name: "Later", startsAt: new Date(clock.now().getTime() + 8 * HOUR) });
    const toCancel = await insertEvent(pool, user.id, { name: "Cancelled" });
    await book(soon.id);
    await book(later.id);
    const c = await book(toCancel.id);
    await request(app).post(`/api/bookings/${c.body.booking.id}/cancel`).set(bearer(user.token));

    clock.advance(2 * HOUR);
    const res = await mine();

    const byName = Object.fromEntries(
      res.body.items.map((b: { event: { name: string }; canCancel: boolean }) => [b.event.name, b.canCancel]),
    );
    expect(byName).toEqual({ Soon: false, Later: true, Cancelled: false });
  });

  it("should return an empty list for a user with no bookings", async () => {
    const res = await mine();
    expect(res.body.items).toEqual([]);
  });
});
