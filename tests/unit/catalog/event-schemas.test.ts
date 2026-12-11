import { describe, expect, it } from "vitest";
import {
  addSeatsSchema,
  createEventSchema,
  searchQuerySchema,
  updateEventSchema,
} from "../../../apps/api/src/modules/catalog/catalog.schemas.js";

const validEvent = {
  eventCode: "ROCK-2030",
  name: "Rock Night",
  venue: "NSCI Dome",
  category: "concert",
  startsAt: "2030-06-01T18:30:00.000Z",
  ticketPricePaise: 150_000,
  capacity: 500,
};

const ok = (schema: { safeParse(v: unknown): { success: boolean } }, v: unknown) => schema.safeParse(v).success;

describe("createEventSchema", () => {
  it("should accept a valid event", () => {
    expect(ok(createEventSchema, validEvent)).toBe(true);
  });

  it.each([
    ["an unknown category", { category: "opera" }],
    ["a negative price", { ticketPricePaise: -1 }],
    ["a fractional price", { ticketPricePaise: 10.5 }],
    ["a price above the cap", { ticketPricePaise: 10_000_001 }],
    ["zero capacity", { capacity: 0 }],
    ["a fractional capacity", { capacity: 1.5 }],
    ["capacity above the cap", { capacity: 100_001 }],
    ["a code with spaces", { eventCode: "ROCK 2030" }],
    ["a too-short code", { eventCode: "AB" }],
    ["a non-ISO date", { startsAt: "next friday" }],
    ["a ticket cap of zero", { maxTicketsPerUser: 0 }],
  ])("should reject %s", (_label, override) => {
    expect(ok(createEventSchema, { ...validEvent, ...override })).toBe(false);
  });

  it("should reject seatsAvailable: seats start equal to capacity", () => {
    expect(ok(createEventSchema, { ...validEvent, seatsAvailable: 10 })).toBe(false);
  });
});

describe("updateEventSchema", () => {
  it("should require the version for optimistic locking", () => {
    expect(ok(updateEventSchema, { name: "New name" })).toBe(false);
    expect(ok(updateEventSchema, { name: "New name", version: 1 })).toBe(true);
  });

  // Seats change only through add-seats and bookings, never through PUT.
  it("should reject seatsAvailable and capacity", () => {
    expect(ok(updateEventSchema, { version: 1, seatsAvailable: 100 })).toBe(false);
    expect(ok(updateEventSchema, { version: 1, capacity: 100 })).toBe(false);
  });
});

describe("addSeatsSchema", () => {
  it.each([[0], [-5], [2.5], ["50"], [100_001]])("should reject seats = %s", (seats) => {
    expect(ok(addSeatsSchema, { seats })).toBe(false);
  });

  it("should accept a positive whole number", () => {
    expect(ok(addSeatsSchema, { seats: 50 })).toBe(true);
  });
});

describe("searchQuerySchema", () => {
  it("should accept an empty query", () => {
    expect(ok(searchQuerySchema, {})).toBe(true);
  });

  it("should reject a date range where from is after to", () => {
    expect(ok(searchQuerySchema, { from: "2030-02-01", to: "2030-01-01" })).toBe(false);
  });

  it("should reject a price range where min is above max", () => {
    expect(ok(searchQuerySchema, { minPrice: "500", maxPrice: "100" })).toBe(false);
  });

  it("should cap the search text at 100 characters", () => {
    expect(ok(searchQuerySchema, { q: "a".repeat(101) })).toBe(false);
  });

  it("should cap the page size at 50", () => {
    expect(ok(searchQuerySchema, { limit: "51" })).toBe(false);
  });
});
