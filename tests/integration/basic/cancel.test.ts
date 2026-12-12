import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { FakeClock, HOUR } from "../../support/fake-clock.js";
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

describe("POST /api/bookings/:id/cancel", () => {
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

  async function bookTwo(startsAt?: Date) {
    const event = await insertEvent(pool, user.id, { capacity: 10, ...(startsAt ? { startsAt } : {}) });
    const res = await request(app).post(`/api/events/${event.id}/book`).set(bearer(user.token)).send({ tickets: 2 });
    return { event, bookingId: res.body.booking.id as string };
  }
  const cancel = (bookingId: string, token = user.token) =>
    request(app).post(`/api/bookings/${bookingId}/cancel`).set(bearer(token));

  it("should mark the booking cancelled, return its seats and log BOOKING_CANCELLED", async () => {
    const { event, bookingId } = await bookTwo();

    const res = await cancel(bookingId);

    expect({
      status: res.status,
      bookingStatus: res.body.booking.status,
      seats: await seatsOf(pool, event.id),
      invariant: await seatInvariantHolds(pool, event.id),
      log: await logTypes(pool, bookingId),
    }).toEqual({
      status: 200,
      bookingStatus: "CANCELLED",
      seats: 10,
      invariant: true,
      log: ["BOOKING_CONFIRMED", "BOOKING_CANCELLED"],
    });
  });

  it("should return 409 ALREADY_CANCELLED on a second cancel without returning seats twice", async () => {
    const { event, bookingId } = await bookTwo();
    await cancel(bookingId);

    expectError(await cancel(bookingId), 409, "ALREADY_CANCELLED");
    expect(await seatsOf(pool, event.id)).toBe(10);
  });

  it("should return 409 EVENT_STARTED after the event has started", async () => {
    const { event, bookingId } = await bookTwo(new Date(clock.now().getTime() + HOUR));
    clock.advance(HOUR);

    expectError(await cancel(bookingId), 409, "EVENT_STARTED");
    expect(await seatsOf(pool, event.id)).toBe(8);
  });

  // Venues need a firm headcount: cancellation closes 5 hours before doors.
  it("should return 409 CANCELLATION_CLOSED inside the last 5 hours, keeping the seats sold", async () => {
    const { event, bookingId } = await bookTwo(new Date(clock.now().getTime() + 6 * HOUR));
    clock.advance(HOUR + 60_000);

    expectError(await cancel(bookingId), 409, "CANCELLATION_CLOSED");
    expect(await seatsOf(pool, event.id)).toBe(8);
  });

  it("should still allow a cancel just before the 5-hour cutoff", async () => {
    const { bookingId } = await bookTwo(new Date(clock.now().getTime() + 6 * HOUR));
    clock.advance(HOUR - 60_000);

    expect((await cancel(bookingId)).status).toBe(200);
  });

  it("should report canCancel false in My bookings once inside the cutoff", async () => {
    await bookTwo(new Date(clock.now().getTime() + 4 * HOUR));
    const res = await request(app).get("/api/bookings/me").set(bearer(user.token));
    expect(res.body.items[0].canCancel).toBe(false);
  });

  it("should return 404 BOOKING_NOT_FOUND for an unknown booking id", async () => {
    expectError(await cancel("00000000-0000-4000-8000-000000000000"), 404, "BOOKING_NOT_FOUND");
  });
});
