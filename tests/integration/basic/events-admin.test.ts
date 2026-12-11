import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import {
  bearer,
  insertEvent,
  logTypes,
  registerAdmin,
  registerUser,
  seatsOf,
  type TestUser,
} from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";

const inAWeek = () => new Date(Date.now() + 7 * 86_400_000).toISOString();

const newEvent = (overrides: Record<string, unknown> = {}) => ({
  eventCode: "ROCK-2030",
  name: "Rock Night",
  venue: "NSCI Dome",
  category: "concert",
  startsAt: inAWeek(),
  ticketPricePaise: 150_000,
  capacity: 200,
  ...overrides,
});

describe("admin event management", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });
  let admin: TestUser;

  beforeEach(async () => {
    await truncateAll(pool);
    admin = await registerAdmin(app, pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  describe("POST /api/events", () => {
    it("should create an event with seats equal to capacity and return 201", async () => {
      const res = await request(app).post("/api/events").set(bearer(admin.token)).send(newEvent());

      expect(res.status).toBe(201);
      expect(res.body.event).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          eventCode: "ROCK-2030",
          name: "Rock Night",
          venue: "NSCI Dome",
          category: "concert",
          ticketPricePaise: 150_000,
          capacity: 200,
          seatsAvailable: 200,
          maxTicketsPerUser: 10,
          version: 1,
        }),
      );
    });

    it("should return 409 EVENT_CODE_TAKEN for a duplicate code in another case and add no row", async () => {
      await request(app).post("/api/events").set(bearer(admin.token)).send(newEvent());
      const res = await request(app)
        .post("/api/events")
        .set(bearer(admin.token))
        .send(newEvent({ eventCode: "rock-2030" }));

      expectError(res, 409, "EVENT_CODE_TAKEN");
      const { rows } = await pool.query("SELECT count(*)::int AS n FROM events");
      expect(rows[0].n).toBe(1);
    });

    it("should return 400 for an event that starts in the past", async () => {
      const res = await request(app)
        .post("/api/events")
        .set(bearer(admin.token))
        .send(newEvent({ startsAt: "2020-01-01T00:00:00.000Z" }));
      expectError(res, 400, "VALIDATION_FAILED");
    });

    it("should log EVENT_CREATED", async () => {
      const res = await request(app).post("/api/events").set(bearer(admin.token)).send(newEvent());
      expect(await logTypes(pool, res.body.event.id)).toEqual(["EVENT_CREATED"]);
    });
  });

  describe("PUT /api/events/:id", () => {
    it("should update details and bump the version", async () => {
      const event = await insertEvent(pool, admin.id);
      const res = await request(app)
        .put(`/api/events/${event.id}`)
        .set(bearer(admin.token))
        .send({ name: "Rock Night II", version: 1 });

      expect({ status: res.status, name: res.body.event.name, version: res.body.event.version }).toEqual({
        status: 200,
        name: "Rock Night II",
        version: 2,
      });
    });

    it("should allow keeping its own event code", async () => {
      const event = await insertEvent(pool, admin.id, { eventCode: "SAME-1" });
      const res = await request(app)
        .put(`/api/events/${event.id}`)
        .set(bearer(admin.token))
        .send({ eventCode: "SAME-1", version: 1 });
      expect(res.status).toBe(200);
    });

    it("should return 409 EVENT_CODE_TAKEN when changing to another event's code", async () => {
      await insertEvent(pool, admin.id, { eventCode: "TAKEN-1" });
      const event = await insertEvent(pool, admin.id, { eventCode: "MINE-1" });
      const res = await request(app)
        .put(`/api/events/${event.id}`)
        .set(bearer(admin.token))
        .send({ eventCode: "taken-1", version: 1 });
      expectError(res, 409, "EVENT_CODE_TAKEN");
    });

    it("should return 409 EVENT_MODIFIED for a stale version", async () => {
      const event = await insertEvent(pool, admin.id);
      await request(app).put(`/api/events/${event.id}`).set(bearer(admin.token)).send({ name: "A", version: 1 });
      const res = await request(app)
        .put(`/api/events/${event.id}`)
        .set(bearer(admin.token))
        .send({ name: "B", version: 1 });
      expectError(res, 409, "EVENT_MODIFIED");
    });

    it("should return 400 when the body tries to set seatsAvailable", async () => {
      const event = await insertEvent(pool, admin.id, { capacity: 10 });
      const res = await request(app)
        .put(`/api/events/${event.id}`)
        .set(bearer(admin.token))
        .send({ seatsAvailable: 9999, version: 1 });
      expectError(res, 400, "VALIDATION_FAILED");
      expect(await seatsOf(pool, event.id)).toBe(10);
    });

    it("should not change the total of an existing booking when the price changes", async () => {
      const user = await registerUser(app);
      const event = await insertEvent(pool, admin.id, { pricePaise: 10_000 });
      await request(app).post(`/api/events/${event.id}/book`).set(bearer(user.token)).send({ tickets: 2 });

      await request(app)
        .put(`/api/events/${event.id}`)
        .set(bearer(admin.token))
        .send({ ticketPricePaise: 99_000, version: 1 });

      const { rows } = await pool.query("SELECT total_price_paise::int AS t FROM bookings");
      expect(rows[0].t).toBe(20_000);
    });

    it("should return 404 EVENT_NOT_FOUND for an unknown id", async () => {
      const res = await request(app)
        .put("/api/events/00000000-0000-4000-8000-000000000000")
        .set(bearer(admin.token))
        .send({ name: "x", version: 1 });
      expectError(res, 404, "EVENT_NOT_FOUND");
    });
  });

  describe("DELETE /api/events/:id", () => {
    it("should soft-delete an event with no active bookings, hide it, and log EVENT_DELETED", async () => {
      const event = await insertEvent(pool, admin.id);
      const res = await request(app).delete(`/api/events/${event.id}`).set(bearer(admin.token));

      const list = await request(app).get("/api/events").set(bearer(admin.token));
      const { rows } = await pool.query("SELECT deleted_at FROM events WHERE id = $1", [event.id]);
      expect({
        status: res.status,
        listed: list.body.items.some((e: { id: string }) => e.id === event.id),
        rowKept: rows.length === 1 && rows[0].deleted_at !== null,
        log: await logTypes(pool, event.id),
      }).toEqual({ status: 204, listed: false, rowKept: true, log: ["EVENT_DELETED"] });
    });

    it("should return 409 EVENT_HAS_BOOKINGS when a confirmed booking exists", async () => {
      const user = await registerUser(app);
      const event = await insertEvent(pool, admin.id);
      await request(app).post(`/api/events/${event.id}/book`).set(bearer(user.token)).send({ tickets: 1 });

      const res = await request(app).delete(`/api/events/${event.id}`).set(bearer(admin.token));
      expectError(res, 409, "EVENT_HAS_BOOKINGS");
    });

    it("should allow deleting when every booking is cancelled", async () => {
      const user = await registerUser(app);
      const event = await insertEvent(pool, admin.id);
      const booked = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set(bearer(user.token))
        .send({ tickets: 1 });
      await request(app).post(`/api/bookings/${booked.body.booking.id}/cancel`).set(bearer(user.token));

      const res = await request(app).delete(`/api/events/${event.id}`).set(bearer(admin.token));
      expect(res.status).toBe(204);
    });
  });

  describe("POST /api/events/:id/add-seats", () => {
    it("should raise seats and capacity by exactly the amount and log SEATS_ADDED", async () => {
      const event = await insertEvent(pool, admin.id, { capacity: 100, seatsAvailable: 40 });
      const res = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set(bearer(admin.token))
        .send({ seats: 50 });

      expect({
        status: res.status,
        seats: res.body.event.seatsAvailable,
        capacity: res.body.event.capacity,
        log: await logTypes(pool, event.id),
      }).toEqual({ status: 200, seats: 90, capacity: 150, log: ["SEATS_ADDED"] });
    });

    it.each([[0], [-5], [2.5], ["50"]])("should return 400 for seats = %j and leave seats unchanged", async (seats) => {
      const event = await insertEvent(pool, admin.id, { capacity: 100 });
      const res = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set(bearer(admin.token))
        .send({ seats });
      expectError(res, 400, "VALIDATION_FAILED");
      expect(await seatsOf(pool, event.id)).toBe(100);
    });

    it("should return 404 for an unknown event", async () => {
      const res = await request(app)
        .post("/api/events/00000000-0000-4000-8000-000000000000/add-seats")
        .set(bearer(admin.token))
        .send({ seats: 5 });
      expectError(res, 404, "EVENT_NOT_FOUND");
    });
  });
});
