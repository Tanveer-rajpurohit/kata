import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { bearer, insertEvent, registerAdmin, registerUser } from "../../support/fixtures.js";

// Two doors, one ticket: staff scan the same QR at the same instant. Every scan
// is let through (re-entry is allowed), but exactly one may be the first scan,
// and the count must not lose an increment.
describe("concurrent scans of one ticket", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });

  beforeEach(async () => {
    await truncateAll(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it("should mark exactly one of 8 simultaneous scans as the first and count all 8", async () => {
    const user = await registerUser(app);
    const admin = await registerAdmin(app, pool);
    const event = await insertEvent(pool, admin.id, { capacity: 10 });
    const booked = await request(app).post(`/api/events/${event.id}/book`).set(bearer(user.token)).send({ tickets: 2 });
    const ticket = await request(app).get(`/api/bookings/${booked.body.booking.id}/ticket`).set(bearer(user.token));

    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        request(app).post(`/api/events/${event.id}/check-in`).set(bearer(admin.token)).send({ code: ticket.body.ticket.code }),
      ),
    );
    const firsts = results.filter((r) => r.body.checkIn?.isFirstScan === true).length;
    const counts = results.map((r) => r.body.checkIn?.scanCount).sort((a, b) => a - b);

    expect({ statuses: [...new Set(results.map((r) => r.status))], firsts, counts }).toEqual({
      statuses: [200],
      firsts: 1,
      counts: [1, 2, 3, 4, 5, 6, 7, 8],
    });
  });
});
