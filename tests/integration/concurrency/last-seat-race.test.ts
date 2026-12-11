import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { bearer, insertEvent, registerUser, seatInvariantHolds, seatsOf, type TestUser } from "../../support/fixtures.js";

// The core overselling guarantee. Many users hit "Book" at the same instant;
// the conditional UPDATE on the event row lets exactly as many through as
// there are seats. Requests are fired together with Promise.all.
describe("concurrent booking of the last seats", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });
  let users: TestUser[];

  beforeEach(async () => {
    await truncateAll(pool);
    users = [];
    for (let i = 0; i < 50; i++) users.push(await registerUser(app));
  }, 120_000);
  afterAll(async () => {
    await pool.end();
  });

  const bookAll = (eventId: string, tickets = 1) =>
    Promise.all(
      users.map((u) => request(app).post(`/api/events/${eventId}/book`).set(bearer(u.token)).send({ tickets })),
    );

  const tally = (statuses: number[]) =>
    statuses.reduce<Record<number, number>>((acc, s) => ({ ...acc, [s]: (acc[s] ?? 0) + 1 }), {});

  it("should sell the single last seat to exactly one of 50 simultaneous buyers", async () => {
    const event = await insertEvent(pool, users[0]!.id, { capacity: 1 });

    const results = await bookAll(event.id);

    const { rows } = await pool.query(
      "SELECT count(*)::int AS n FROM bookings WHERE event_id = $1 AND status = 'CONFIRMED'",
      [event.id],
    );
    expect({
      statuses: tally(results.map((r) => r.status)),
      seats: await seatsOf(pool, event.id),
      confirmed: rows[0].n,
      invariant: await seatInvariantHolds(pool, event.id),
    }).toEqual({ statuses: { 201: 1, 409: 49 }, seats: 0, confirmed: 1, invariant: true });
  });

  it("should sell exactly 10 of 10 seats to 50 simultaneous buyers and never go negative", async () => {
    const event = await insertEvent(pool, users[0]!.id, { capacity: 10 });

    const results = await bookAll(event.id);

    expect({
      statuses: tally(results.map((r) => r.status)),
      seats: await seatsOf(pool, event.id),
      invariant: await seatInvariantHolds(pool, event.id),
      noServerErrors: results.every((r) => r.status < 500),
    }).toEqual({ statuses: { 201: 10, 409: 40 }, seats: 0, invariant: true, noServerErrors: true });
  });

  it("should give every loser the NOT_ENOUGH_SEATS error, not a generic failure", async () => {
    const event = await insertEvent(pool, users[0]!.id, { capacity: 5 });
    const results = await bookAll(event.id);
    const codes = new Set(results.filter((r) => r.status === 409).map((r) => r.body.error.code));
    expect([...codes]).toEqual(["NOT_ENOUGH_SEATS"]);
  });

  it("should never oversell when buyers ask for different ticket counts", async () => {
    const event = await insertEvent(pool, users[0]!.id, { capacity: 7 });
    const results = await Promise.all(
      users.map((u, i) =>
        request(app).post(`/api/events/${event.id}/book`).set(bearer(u.token)).send({ tickets: (i % 3) + 1 }),
      ),
    );
    const sold = results
      .filter((r) => r.status === 201)
      .reduce((sum, r) => sum + (r.body.booking.tickets as number), 0);
    expect({ soldAtMostCapacity: sold <= 7, seats: await seatsOf(pool, event.id), invariant: await seatInvariantHolds(pool, event.id) })
      .toEqual({ soldAtMostCapacity: true, seats: 7 - sold, invariant: true });
  });
});
