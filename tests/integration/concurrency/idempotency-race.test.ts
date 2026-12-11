import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { bearer, insertEvent, registerUser, seatsOf } from "../../support/fixtures.js";

// A double-click or a client retry sends the same key twice, possibly before
// the first request has committed. The second must wait and replay, not book again.
describe("idempotent booking under concurrency", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });

  beforeEach(async () => {
    await truncateAll(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it("should create one booking when 10 identical requests with one key arrive together", async () => {
    const user = await registerUser(app);
    const event = await insertEvent(pool, user.id, { capacity: 50 });

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set(bearer(user.token))
          .set("Idempotency-Key", "double-click-0001")
          .send({ tickets: 2 }),
      ),
    );

    const { rows } = await pool.query("SELECT count(*)::int AS n FROM bookings");
    const ids = new Set(results.filter((r) => r.status === 201).map((r) => r.body.booking.id));
    expect({
      bookings: rows[0].n,
      distinctIds: ids.size,
      seats: await seatsOf(pool, event.id),
      serverErrors: results.filter((r) => r.status >= 500).length,
    }).toEqual({ bookings: 1, distinctIds: 1, seats: 48, serverErrors: 0 });
  });
});
