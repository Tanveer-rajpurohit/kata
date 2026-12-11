import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { insertEvent, registerUser } from "../../support/fixtures.js";

// The database is the last line of defence: even if app code has a bug, these
// invariants cannot be broken. Each test talks SQL directly, bypassing the API.
describe("database constraints", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });
  let userId: string;

  beforeEach(async () => {
    await truncateAll(pool);
    userId = (await registerUser(app)).id;
  });
  afterAll(async () => {
    await pool.end();
  });

  const insertBooking = (eventId: string, fields: Partial<Record<string, unknown>> = {}) =>
    pool.query(
      `INSERT INTO bookings (user_id, event_id, tickets, unit_price_paise, total_price_paise, status, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        fields.user_id ?? userId,
        eventId,
        fields.tickets ?? 1,
        fields.unit ?? 100,
        fields.total ?? 100,
        fields.status ?? "CONFIRMED",
        fields.expires_at ?? null,
      ],
    );

  it("should reject seats_available below zero", async () => {
    const event = await insertEvent(pool, userId, { capacity: 5 });
    await expect(
      pool.query("UPDATE events SET seats_available = -1 WHERE id = $1", [event.id]),
    ).rejects.toThrow(/check constraint/);
  });

  it("should reject seats_available above capacity", async () => {
    const event = await insertEvent(pool, userId, { capacity: 5 });
    await expect(
      pool.query("UPDATE events SET seats_available = 6 WHERE id = $1", [event.id]),
    ).rejects.toThrow(/events_seats_within_capacity/);
  });

  it("should reject a duplicate event code in a different case", async () => {
    await insertEvent(pool, userId, { eventCode: "ROCK-2030" });
    await expect(insertEvent(pool, userId, { eventCode: "rock-2030" })).rejects.toThrow(
      /events_event_code_lower_uq/,
    );
  });

  it("should allow reusing the code of a soft-deleted event", async () => {
    const old = await insertEvent(pool, userId, { eventCode: "ROCK-2030" });
    await pool.query("UPDATE events SET deleted_at = now() WHERE id = $1", [old.id]);
    await expect(insertEvent(pool, userId, { eventCode: "ROCK-2030" })).resolves.toBeDefined();
  });

  it("should reject a booking with zero tickets", async () => {
    const event = await insertEvent(pool, userId);
    await expect(insertBooking(event.id, { tickets: 0, total: 0 })).rejects.toThrow(/check constraint/);
  });

  it("should reject a total price that is not unit price times tickets", async () => {
    const event = await insertEvent(pool, userId);
    await expect(insertBooking(event.id, { tickets: 2, unit: 100, total: 150 })).rejects.toThrow(
      /bookings_total_matches/,
    );
  });

  it("should reject a HELD booking without expires_at and a CONFIRMED one with it", async () => {
    const event = await insertEvent(pool, userId);
    await expect(insertBooking(event.id, { status: "HELD" })).rejects.toThrow(/bookings_expires_iff_held/);
    await expect(
      insertBooking(event.id, { status: "CONFIRMED", expires_at: new Date() }),
    ).rejects.toThrow(/bookings_expires_iff_held/);
  });

  it("should allow only one live hold per user per event", async () => {
    const event = await insertEvent(pool, userId);
    const later = new Date(Date.now() + 300_000);
    await insertBooking(event.id, { status: "HELD", expires_at: later });
    await expect(insertBooking(event.id, { status: "HELD", expires_at: later })).rejects.toThrow(
      /bookings_one_live_hold_uq/,
    );
  });

  it("should refuse to hard-delete an event that has bookings", async () => {
    const event = await insertEvent(pool, userId);
    await insertBooking(event.id);
    await expect(pool.query("DELETE FROM events WHERE id = $1", [event.id])).rejects.toThrow(
      /foreign key/,
    );
  });

  it("should bump updated_at on update", async () => {
    const event = await insertEvent(pool, userId);
    const before = (await pool.query("SELECT updated_at FROM events WHERE id=$1", [event.id])).rows[0].updated_at;
    await new Promise((r) => setTimeout(r, 10));
    const after = (
      await pool.query("UPDATE events SET name = 'Renamed' WHERE id=$1 RETURNING updated_at", [event.id])
    ).rows[0].updated_at;
    expect(after.getTime()).toBeGreaterThan(before.getTime());
  });
});
