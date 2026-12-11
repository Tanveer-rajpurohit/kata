import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sweepExpiredHolds } from "../../../apps/api/src/modules/holds/hold-sweeper.js";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { FakeClock, MINUTE } from "../../support/fake-clock.js";
import { bearer, insertEvent, registerUser, seatInvariantHolds, seatsOf, type TestUser } from "../../support/fixtures.js";

// Seats coming back twice is the mirror image of overselling. Every state
// change is a conditional UPDATE on status, so only one racer can win.
describe("races on a single booking", () => {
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

  it("should return the seats exactly once when the same booking is cancelled 10 times at once", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10 });
    const booked = await request(app).post(`/api/events/${event.id}/book`).set(bearer(user.token)).send({ tickets: 3 });

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app).post(`/api/bookings/${booked.body.booking.id}/cancel`).set(bearer(user.token)),
      ),
    );

    expect({
      ok: results.filter((r) => r.status === 200).length,
      conflicts: results.filter((r) => r.status === 409).length,
      seats: await seatsOf(pool, event.id),
      invariant: await seatInvariantHolds(pool, event.id),
    }).toEqual({ ok: 1, conflicts: 9, seats: 10, invariant: true });
  });

  it("should let exactly one of confirm and expiry win when they race", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10 });
    const held = await request(app).post(`/api/events/${event.id}/hold`).set(bearer(user.token)).send({ tickets: 2 });
    // Exactly at expiry: confirm must lose to the rule, the sweeper may win.
    clock.advance(5 * MINUTE);

    const [confirmRes, swept] = await Promise.all([
      request(app).post(`/api/bookings/${held.body.booking.id}/confirm`).set(bearer(user.token)),
      sweepExpiredHolds(pool, clock.now()),
    ]);

    const { rows } = await pool.query("SELECT status FROM bookings WHERE id = $1", [held.body.booking.id]);
    expect({
      confirm: confirmRes.status,
      finalStatus: rows[0].status,
      swept,
      seats: await seatsOf(pool, event.id),
      invariant: await seatInvariantHolds(pool, event.id),
    }).toEqual({ confirm: 409, finalStatus: "EXPIRED", swept: 1, seats: 10, invariant: true });
  });

  it("should return expired seats once when 5 sweepers run at the same time", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 20 });
    for (let i = 0; i < 4; i++) {
      const u = await registerUser(app);
      await request(app).post(`/api/events/${event.id}/hold`).set(bearer(u.token)).send({ tickets: 2 });
    }
    clock.advance(5 * MINUTE);

    const counts = await Promise.all(Array.from({ length: 5 }, () => sweepExpiredHolds(pool, clock.now())));

    expect({
      totalSwept: counts.reduce((a, b) => a + b, 0),
      seats: await seatsOf(pool, event.id),
      invariant: await seatInvariantHolds(pool, event.id),
    }).toEqual({ totalSwept: 4, seats: 20, invariant: true });
  });

  it("should never let one user exceed the ticket cap with parallel bookings", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 100, maxTicketsPerUser: 4 });

    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        request(app).post(`/api/events/${event.id}/book`).set(bearer(user.token)).send({ tickets: 1 }),
      ),
    );

    const { rows } = await pool.query(
      "SELECT coalesce(sum(tickets),0)::int AS t FROM bookings WHERE user_id = $1 AND status = 'CONFIRMED'",
      [user.id],
    );
    expect({ ok: results.filter((r) => r.status === 201).length, ticketsHeld: rows[0].t }).toEqual({ ok: 4, ticketsHeld: 4 });
  });

  it("should never deadlock when cancels and new bookings hit the same event together", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 50 });
    const others: TestUser[] = [];
    for (let i = 0; i < 10; i++) others.push(await registerUser(app));
    const bookings = [];
    for (const u of others) {
      const r = await request(app).post(`/api/events/${event.id}/book`).set(bearer(u.token)).send({ tickets: 1 });
      bookings.push({ u, id: r.body.booking.id as string });
    }

    const results = await Promise.all([
      ...bookings.map(({ u, id }) => request(app).post(`/api/bookings/${id}/cancel`).set(bearer(u.token))),
      ...others.map((u) => request(app).post(`/api/events/${event.id}/book`).set(bearer(u.token)).send({ tickets: 1 })),
    ]);

    expect({
      serverErrors: results.filter((r) => r.status >= 500).length,
      invariant: await seatInvariantHolds(pool, event.id),
    }).toEqual({ serverErrors: 0, invariant: true });
  });
});
