import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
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

describe("POST /api/events/:id/book", () => {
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

  const book = (eventId: string, body: unknown, token = user.token) =>
    request(app).post(`/api/events/${eventId}/book`).set(bearer(token)).send(body as object);

  it("should confirm the booking, store the price at booking time and take the seats", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10, pricePaise: 150_000 });

    const res = await book(event.id, { tickets: 2 });

    expect(res.status).toBe(201);
    expect(res.body.booking).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        eventId: event.id,
        tickets: 2,
        unitPricePaise: 150_000,
        totalPricePaise: 300_000,
        status: "CONFIRMED",
        createdAt: expect.any(String),
      }),
    );
    expect(await seatsOf(pool, event.id)).toBe(8);
    expect(await seatInvariantHolds(pool, event.id)).toBe(true);
  });

  it("should record the booking for the caller", async () => {
    const event = await insertEvent(pool, user.id);
    const res = await book(event.id, { tickets: 1 });
    const { rows } = await pool.query("SELECT user_id FROM bookings WHERE id = $1", [res.body.booking.id]);
    expect(rows[0].user_id).toBe(user.id);
  });

  it.each([[0], [-1], [1.5], ["2"], [null]])(
    "should return 400 for tickets = %j and leave seats unchanged",
    async (tickets) => {
      const event = await insertEvent(pool, user.id, { capacity: 10 });
      expectError(await book(event.id, { tickets }), 400, "VALIDATION_FAILED");
      expect(await seatsOf(pool, event.id)).toBe(10);
    },
  );

  it("should return 400 when tickets is missing", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10 });
    expectError(await book(event.id, {}), 400, "VALIDATION_FAILED");
  });

  it("should return 409 NOT_ENOUGH_SEATS when asking for more than remain, leaving seats unchanged", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10, seatsAvailable: 3 });
    expectError(await book(event.id, { tickets: 4 }), 409, "NOT_ENOUGH_SEATS");
    expect(await seatsOf(pool, event.id)).toBe(3);
  });

  it("should allow booking exactly the remaining seats", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10, seatsAvailable: 3 });
    expect((await book(event.id, { tickets: 3 })).status).toBe(201);
    expect(await seatsOf(pool, event.id)).toBe(0);
  });

  it("should return 409 NOT_ENOUGH_SEATS for a sold-out event", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10, seatsAvailable: 0 });
    expectError(await book(event.id, { tickets: 1 }), 409, "NOT_ENOUGH_SEATS");
  });

  it("should return 409 EVENT_STARTED for an event that has started, leaving seats unchanged", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10, startsAt: new Date(clock.now().getTime() + MINUTE) });
    clock.advance(MINUTE);
    expectError(await book(event.id, { tickets: 1 }), 409, "EVENT_STARTED");
    expect(await seatsOf(pool, event.id)).toBe(10);
  });

  it("should return 409 TICKET_CAP_EXCEEDED once the per-user cap is reached across bookings", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 100, maxTicketsPerUser: 4 });
    expect((await book(event.id, { tickets: 3 })).status).toBe(201);

    expectError(await book(event.id, { tickets: 2 }), 409, "TICKET_CAP_EXCEEDED");
    expect(await seatsOf(pool, event.id)).toBe(97);
  });

  it("should not count another user's tickets toward my cap", async () => {
    const other = await registerUser(app);
    const event = await insertEvent(pool, user.id, { capacity: 100, maxTicketsPerUser: 4 });
    await book(event.id, { tickets: 4 }, other.token);
    expect((await book(event.id, { tickets: 4 })).status).toBe(201);
  });

  it("should return 404 EVENT_NOT_FOUND for an unknown or soft-deleted event", async () => {
    const event = await insertEvent(pool, user.id);
    await pool.query("UPDATE events SET deleted_at = now() WHERE id = $1", [event.id]);
    expectError(await book(event.id, { tickets: 1 }), 404, "EVENT_NOT_FOUND");
  });

  it("should log BOOKING_CONFIRMED for the new booking", async () => {
    const event = await insertEvent(pool, user.id);
    const res = await book(event.id, { tickets: 1 });
    expect(await logTypes(pool, res.body.booking.id)).toEqual(["BOOKING_CONFIRMED"]);
  });

  it("should roll back the booking and the seats when the log write fails", async () => {
    const event = await insertEvent(pool, user.id, { capacity: 10 });
    // Force the audit insert to fail inside the booking transaction.
    await pool.query("ALTER TABLE event_log ADD CONSTRAINT test_block_booking_log CHECK (type <> 'BOOKING_CONFIRMED')");
    try {
      const res = await book(event.id, { tickets: 2 });
      const { rows } = await pool.query("SELECT count(*)::int AS n FROM bookings");
      expect({ status: res.status, bookings: rows[0].n, seats: await seatsOf(pool, event.id) }).toEqual({
        status: 500,
        bookings: 0,
        seats: 10,
      });
    } finally {
      await pool.query("ALTER TABLE event_log DROP CONSTRAINT test_block_booking_log");
    }
  });

  describe("Idempotency-Key", () => {
    it("should return the same booking for a repeated key and body, creating only one", async () => {
      const event = await insertEvent(pool, user.id, { capacity: 10 });
      const send = () =>
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set(bearer(user.token))
          .set("Idempotency-Key", "retry-key-0001")
          .send({ tickets: 2 });

      const first = await send();
      const second = await send();
      const { rows } = await pool.query("SELECT count(*)::int AS n FROM bookings");

      expect({
        statuses: [first.status, second.status],
        sameBooking: first.body.booking.id === second.body.booking.id,
        bookings: rows[0].n,
        seats: await seatsOf(pool, event.id),
      }).toEqual({ statuses: [201, 201], sameBooking: true, bookings: 1, seats: 8 });
    });

    it("should return 422 IDEMPOTENCY_KEY_REUSED for the same key with a different body", async () => {
      const event = await insertEvent(pool, user.id, { capacity: 10 });
      const send = (tickets: number) =>
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set(bearer(user.token))
          .set("Idempotency-Key", "retry-key-0002")
          .send({ tickets });

      await send(1);
      expectError(await send(3), 422, "IDEMPOTENCY_KEY_REUSED");
    });

    it("should scope keys per user", async () => {
      const other = await registerUser(app);
      const event = await insertEvent(pool, user.id, { capacity: 10 });
      const send = (token: string) =>
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set(bearer(token))
          .set("Idempotency-Key", "shared-key-0003")
          .send({ tickets: 1 });

      const mine = await send(user.token);
      const theirs = await send(other.token);
      expect(mine.body.booking.id).not.toBe(theirs.body.booking.id);
    });
  });
});
