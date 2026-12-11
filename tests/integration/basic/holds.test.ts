import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sweepExpiredHolds } from "../../../apps/api/src/modules/holds/hold-sweeper.js";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { FakeClock, MINUTE } from "../../support/fake-clock.js";
import {
  bearer,
  insertEvent,
  logTypes,
  registerUser,
  seatInvariantHolds,
  seatsOf,
  type TestUser,
} from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";

const HOLD_MS = 5 * MINUTE;

describe("5-minute seat holds", () => {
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

  const hold = (eventId: string, tickets = 2, token = user.token) =>
    request(app).post(`/api/events/${eventId}/hold`).set(bearer(token)).send({ tickets });
  const confirm = (id: string) => request(app).post(`/api/bookings/${id}/confirm`).set(bearer(user.token));
  const release = (id: string) => request(app).post(`/api/bookings/${id}/release`).set(bearer(user.token));

  it("should take the seats and return a HELD booking expiring in 5 minutes", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10 });

    const res = await hold(event.id);

    expect({
      status: res.status,
      bookingStatus: res.body.booking.status,
      expiresAt: res.body.booking.expiresAt,
      seats: await seatsOf(pool, event.id),
      log: await logTypes(pool, res.body.booking.id),
    }).toEqual({
      status: 201,
      bookingStatus: "HELD",
      expiresAt: new Date(clock.now().getTime() + HOLD_MS).toISOString(),
      seats: 8,
      log: ["BOOKING_HELD"],
    });
  });

  it("should return 409 HOLD_ALREADY_ACTIVE for a second live hold on the same event", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10 });
    await hold(event.id);
    expectError(await hold(event.id, 1), 409, "HOLD_ALREADY_ACTIVE");
    expect(await seatsOf(pool, event.id)).toBe(8);
  });

  it("should count held tickets toward the per-user cap", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10, maxTicketsPerUser: 3 });
    await hold(event.id, 2);
    const res = await request(app).post(`/api/events/${event.id}/book`).set(bearer(user.token)).send({ tickets: 2 });
    expectError(res, 409, "TICKET_CAP_EXCEEDED");
  });

  it("should confirm a hold before it expires", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10 });
    const held = await hold(event.id);
    clock.advance(HOLD_MS - 1000);

    const res = await confirm(held.body.booking.id);

    expect({ status: res.status, bookingStatus: res.body.booking.status, expiresAt: res.body.booking.expiresAt }).toEqual({
      status: 200,
      bookingStatus: "CONFIRMED",
      expiresAt: null,
    });
    expect(await seatsOf(pool, event.id)).toBe(8);
  });

  it("should return 409 HOLD_EXPIRED when confirming at the expiry instant, even before any sweep", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10 });
    const held = await hold(event.id);
    clock.advance(HOLD_MS);

    expectError(await confirm(held.body.booking.id), 409, "HOLD_EXPIRED");
  });

  it("should release a hold early, return its seats once and log HOLD_RELEASED", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10 });
    const held = await hold(event.id);

    const first = await release(held.body.booking.id);
    const second = await release(held.body.booking.id);

    expect({
      first: first.status,
      second: second.status,
      seats: await seatsOf(pool, event.id),
      log: await logTypes(pool, held.body.booking.id),
    }).toEqual({ first: 200, second: 409, seats: 10, log: ["BOOKING_HELD", "HOLD_RELEASED"] });
  });

  it("should let the sweeper expire old holds, return their seats and log HOLD_EXPIRED", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10 });
    const held = await hold(event.id);
    clock.advance(HOLD_MS);

    const swept = await sweepExpiredHolds(pool, clock.now());

    const { rows } = await pool.query("SELECT status FROM bookings WHERE id = $1", [held.body.booking.id]);
    expect({
      swept,
      status: rows[0].status,
      seats: await seatsOf(pool, event.id),
      invariant: await seatInvariantHolds(pool, event.id),
      log: await logTypes(pool, held.body.booking.id),
    }).toEqual({ swept: 1, status: "EXPIRED", seats: 10, invariant: true, log: ["BOOKING_HELD", "HOLD_EXPIRED"] });
  });

  it("should leave unexpired holds alone", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10 });
    await hold(event.id);
    clock.advance(HOLD_MS - 1000);
    expect(await sweepExpiredHolds(pool, clock.now())).toBe(0);
    expect(await seatsOf(pool, event.id)).toBe(8);
  });

  it("should free expired seats inline when someone books a sold-out event", async () => {
    const other = await registerUser(app);
    const event = await insertEvent(pool, user.id, { capacity: 2 });
    await hold(event.id, 2);
    clock.advance(HOLD_MS);

    const res = await request(app).post(`/api/events/${event.id}/book`).set(bearer(other.token)).send({ tickets: 2 });
    expect(res.status).toBe(201);
    expect(await seatInvariantHolds(pool, event.id)).toBe(true);
  });
});
