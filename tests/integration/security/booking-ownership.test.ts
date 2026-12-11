import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { bearer, insertEvent, registerUser, seatsOf, type TestUser } from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";

// IDOR: one user must never read or change another user's booking, and must
// not even learn that it exists (404, not 403).
describe("booking ownership", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });
  let alice: TestUser;
  let mallory: TestUser;
  let aliceBookingId: string;
  let eventId: string;

  beforeEach(async () => {
    await truncateAll(pool);
    alice = await registerUser(app);
    mallory = await registerUser(app);
    const event = await insertEvent(pool, alice.id, { capacity: 10 });
    eventId = event.id;
    const res = await request(app).post(`/api/events/${event.id}/book`).set(bearer(alice.token)).send({ tickets: 2 });
    aliceBookingId = res.body.booking.id;
  });
  afterAll(async () => {
    await pool.end();
  });

  it("should return 404 BOOKING_NOT_FOUND when another user cancels my booking, changing nothing", async () => {
    const res = await request(app).post(`/api/bookings/${aliceBookingId}/cancel`).set(bearer(mallory.token));

    const { rows } = await pool.query("SELECT status FROM bookings WHERE id = $1", [aliceBookingId]);
    expectError(res, 404, "BOOKING_NOT_FOUND");
    expect({ status: rows[0].status, seats: await seatsOf(pool, eventId) }).toEqual({ status: "CONFIRMED", seats: 8 });
  });

  it("should not show my bookings in another user's list", async () => {
    const res = await request(app).get("/api/bookings/me").set(bearer(mallory.token));
    expect(res.body.items).toEqual([]);
  });

  it.each(["confirm", "release"])("should return 404 when another user tries to %s my booking", async (action) => {
    const res = await request(app).post(`/api/bookings/${aliceBookingId}/${action}`).set(bearer(mallory.token));
    expectError(res, 404, "BOOKING_NOT_FOUND");
  });
});
