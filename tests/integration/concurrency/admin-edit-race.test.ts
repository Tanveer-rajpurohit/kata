import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { bearer, insertEvent, registerAdmin, registerUser, seatsOf } from "../../support/fixtures.js";

describe("admin writes racing with each other and with bookings", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });

  beforeEach(async () => {
    await truncateAll(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it("should let exactly one of two simultaneous edits on the same version win", async () => {
    const admin = await registerAdmin(app, pool);
    const event = await insertEvent(pool, admin.id);

    const [a, b] = await Promise.all([
      request(app).put(`/api/events/${event.id}`).set(bearer(admin.token)).send({ venue: "Venue A", version: 1 }),
      request(app).put(`/api/events/${event.id}`).set(bearer(admin.token)).send({ name: "Name B", version: 1 }),
    ]);

    expect([a.status, b.status].sort()).toEqual([200, 409]);
  });

  it("should keep every seat accounted for when add-seats races with 30 bookings", async () => {
    const admin = await registerAdmin(app, pool);
    const event = await insertEvent(pool, admin.id, { capacity: 10 });
    const buyers = [];
    for (let i = 0; i < 30; i++) buyers.push(await registerUser(app));

    const results = await Promise.all([
      ...buyers.map((u) => request(app).post(`/api/events/${event.id}/book`).set(bearer(u.token)).send({ tickets: 1 })),
      request(app).post(`/api/events/${event.id}/add-seats`).set(bearer(admin.token)).send({ seats: 10 }),
    ]);

    const sold = results.filter((r) => r.status === 201).length;
    const { rows } = await pool.query("SELECT capacity FROM events WHERE id = $1", [event.id]);
    expect({ capacity: rows[0].capacity, seatsLeft: await seatsOf(pool, event.id) }).toEqual({
      capacity: 20,
      seatsLeft: 20 - sold,
    });
  });
});
