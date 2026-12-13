import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { bearer, insertEvent, logTypes, registerAdmin, registerUser, type TestUser } from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";

// A confirmed booking has one QR ticket for the whole party. Door staff (admins)
// scan it per event. Re-entry is allowed: a later scan still admits, but tells
// the admin it is not the first scan, when the first one was, and how many so far.
describe("tickets and check-in", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });
  let user: TestUser;
  let admin: TestUser;
  let eventId: string;

  beforeEach(async () => {
    await truncateAll(pool);
    user = await registerUser(app);
    admin = await registerAdmin(app, pool);
    eventId = (await insertEvent(pool, admin.id, { capacity: 20 })).id;
  });
  afterAll(async () => {
    await pool.end();
  });

  const book = async (mode: "book" | "hold" = "book", forEvent = eventId) => {
    const res = await request(app).post(`/api/events/${forEvent}/${mode}`).set(bearer(user.token)).send({ tickets: 3 });
    return res.body.booking.id as string;
  };
  const ticketOf = (bookingId: string, token = user.token) =>
    request(app).get(`/api/bookings/${bookingId}/ticket`).set(bearer(token));
  const codeOf = async (bookingId: string) => (await ticketOf(bookingId)).body.ticket.code as string;
  const scan = (code: string, forEvent = eventId, token = admin.token) =>
    request(app).post(`/api/events/${forEvent}/check-in`).set(bearer(token)).send({ code });

  describe("GET /api/bookings/:id/ticket", () => {
    it("should return the QR code and party size for a confirmed booking", async () => {
      const bookingId = await book();
      const res = await ticketOf(bookingId);
      expect({ status: res.status, bookingId: res.body.ticket.bookingId, tickets: res.body.ticket.tickets, checkedInAt: res.body.ticket.checkedInAt }).toEqual({
        status: 200,
        bookingId,
        tickets: 3,
        checkedInAt: null,
      });
      expect(res.body.ticket.code).toMatch(/^KATA1\.[0-9a-f-]{36}\.[A-Za-z0-9_-]+$/);
    });

    it("should mark a scanned booking as not cancellable in My bookings", async () => {
      await scan(await codeOf(await book()));
      const res = await request(app).get("/api/bookings/me").set(bearer(user.token));
      expect(res.body.items[0].canCancel).toBe(false);
    });

    it("should name the event and the holder, so the ticket page needs no second lookup", async () => {
      const res = await ticketOf(await book());
      expect({ eventId: res.body.ticket.eventId, holderName: res.body.ticket.holderName }).toEqual({ eventId, holderName: "Test User" });
    });

    it("should return 409 TICKET_NOT_AVAILABLE while the seats are only held", async () => {
      expectError(await ticketOf(await book("hold")), 409, "TICKET_NOT_AVAILABLE");
    });

    it("should return 404 for someone else's booking", async () => {
      const bookingId = await book();
      const other = await registerUser(app);
      expectError(await ticketOf(bookingId, other.token), 404, "BOOKING_NOT_FOUND");
    });
  });

  describe("POST /api/events/:id/check-in", () => {
    it("should admit on the first scan and log TICKET_CHECKED_IN", async () => {
      const bookingId = await book();
      const res = await scan(await codeOf(bookingId));
      expect({
        status: res.status,
        bookingId: res.body.checkIn.bookingId,
        tickets: res.body.checkIn.tickets,
        holderName: res.body.checkIn.holderName,
        isFirstScan: res.body.checkIn.isFirstScan,
        scanCount: res.body.checkIn.scanCount,
        hasTime: typeof res.body.checkIn.checkedInAt === "string",
        log: (await logTypes(pool, bookingId)).includes("TICKET_CHECKED_IN"),
      }).toEqual({ status: 200, bookingId, tickets: 3, holderName: "Test User", isFirstScan: true, scanCount: 1, hasTime: true, log: true });
    });

    it("should still admit a later scan (re-entry) but flag it with the first scan time and the count", async () => {
      const code = await codeOf(await book());
      const first = await scan(code);
      await scan(code);
      const third = await scan(code);
      expect({
        status: third.status,
        isFirstScan: third.body.checkIn.isFirstScan,
        scanCount: third.body.checkIn.scanCount,
        checkedInAt: third.body.checkIn.checkedInAt,
      }).toEqual({ status: 200, isFirstScan: false, scanCount: 3, checkedInAt: first.body.checkIn.checkedInAt });
    });

    it("should keep the ticket viewable by its owner after scanning", async () => {
      const bookingId = await book();
      await scan(await codeOf(bookingId));
      const res = await ticketOf(bookingId);
      expect({ status: res.status, hasCode: typeof res.body.ticket.code === "string" }).toEqual({ status: 200, hasCode: true });
    });

    it("should show the ticket as checked in to its owner afterwards", async () => {
      const bookingId = await book();
      await scan(await codeOf(bookingId));
      expect((await ticketOf(bookingId)).body.ticket.checkedInAt).not.toBeNull();
    });

    it("should return 404 TICKET_NOT_FOUND for a tampered code", async () => {
      const code = await codeOf(await book());
      expectError(await scan(`${code.slice(0, -2)}xx`), 404, "TICKET_NOT_FOUND");
    });

    // Door staff can't type a 66-character QR payload; the ticket prints an 8-character Ref instead.
    describe("typed booking reference", () => {
      const refOf = (bookingId: string) => bookingId.slice(-8).toUpperCase();

      it("should admit when staff type the Ref printed under the QR", async () => {
        const bookingId = await book();
        const res = await scan(refOf(bookingId));
        expect({ status: res.status, bookingId: res.body.checkIn?.bookingId, first: res.body.checkIn?.isFirstScan })
          .toEqual({ status: 200, bookingId, first: true });
      });

      it("should accept the Ref in lower case and with spaces around it", async () => {
        const bookingId = await book();
        expect((await scan(`  ${refOf(bookingId).toLowerCase()} `)).status).toBe(200);
      });

      it("should only look the Ref up within the event being scanned", async () => {
        const otherEvent = (await insertEvent(pool, admin.id, { capacity: 20 })).id;
        const bookingId = await book("book", otherEvent);
        expectError(await scan(refOf(bookingId)), 404, "TICKET_NOT_FOUND");
      });

      it("should refuse a Ref for seats that are only held", async () => {
        const bookingId = await book("hold");
        expectError(await scan(refOf(bookingId)), 409, "TICKET_NOT_VALID");
      });
    });

    it("should return 409 TICKET_WRONG_EVENT for a ticket to another event", async () => {
      const otherEvent = (await insertEvent(pool, admin.id, { capacity: 20 })).id;
      const code = await codeOf(await book("book", otherEvent));
      expectError(await scan(code), 409, "TICKET_WRONG_EVENT");
    });

    it("should return 409 TICKET_NOT_VALID for a cancelled booking", async () => {
      const bookingId = await book();
      const code = await codeOf(bookingId);
      await request(app).post(`/api/bookings/${bookingId}/cancel`).set(bearer(user.token));
      expectError(await scan(code), 409, "TICKET_NOT_VALID");
    });

    it("should return 403 for a non-admin", async () => {
      const code = await codeOf(await book());
      expectError(await scan(code, eventId, user.token), 403, "FORBIDDEN");
    });

    it("should return 400 for a missing code", async () => {
      const res = await request(app).post(`/api/events/${eventId}/check-in`).set(bearer(admin.token)).send({});
      expectError(res, 400, "VALIDATION_FAILED");
    });
  });

  it("should not let a checked-in booking be cancelled", async () => {
    const bookingId = await book();
    await scan(await codeOf(bookingId));
    expectError(await request(app).post(`/api/bookings/${bookingId}/cancel`).set(bearer(user.token)), 409, "BOOKING_CHECKED_IN");
  });

  describe("GET /api/events/:id/check-ins", () => {
    const entries = (forEvent = eventId, token = admin.token) =>
      request(app).get(`/api/events/${forEvent}/check-ins`).set(bearer(token));

    it("should list who was admitted, how many people and when, newest first", async () => {
      const first = await book();
      const second = await book();
      await scan(await codeOf(first));
      await scan(await codeOf(second));

      const res = await entries();

      expect(res.status).toBe(200);
      expect(res.body.items.map((e: { ref: string }) => e.ref)).toEqual([second.slice(-8).toUpperCase(), first.slice(-8).toUpperCase()]);
      expect(res.body.items[0]).toMatchObject({ holderName: "Test User", tickets: 3 });
      expect(typeof res.body.items[0].checkedInAt).toBe("string");
      expect(res.body.admittedPeople).toBe(6);
    });

    it("should leave out bookings nobody has scanned yet", async () => {
      await book();
      const res = await entries();
      expect({ items: res.body.items, admittedPeople: res.body.admittedPeople }).toEqual({ items: [], admittedPeople: 0 });
    });

    it("should be for admins only", async () => {
      expectError(await entries(eventId, user.token), 403, "FORBIDDEN");
    });
  });
});
