import { describe, expect, it } from "vitest";
import {
  bookTicketsSchema,
  canCancel,
  totalPricePaise,
} from "../../../apps/api/src/services/booking.rules.js";

const NOW = new Date("2030-01-01T10:00:00Z");
const FUTURE = new Date("2030-01-02T10:00:00Z");
const PAST = new Date("2029-12-31T10:00:00Z");

describe("bookTicketsSchema", () => {
  it.each([[0], [-1], [1.5], ["2"], [null], [51]])("should reject tickets = %j", (tickets) => {
    expect(bookTicketsSchema.safeParse({ tickets }).success).toBe(false);
  });

  it("should reject a missing tickets field", () => {
    expect(bookTicketsSchema.safeParse({}).success).toBe(false);
  });

  it.each([[1], [2], [50]])("should accept tickets = %d", (tickets) => {
    expect(bookTicketsSchema.safeParse({ tickets }).success).toBe(true);
  });
});

describe("totalPricePaise", () => {
  it("should multiply the unit price by the ticket count", () => {
    expect(totalPricePaise(150_000, 3)).toBe(450_000);
  });

  it("should be zero for a free event", () => {
    expect(totalPricePaise(0, 4)).toBe(0);
  });

  it("should not lose precision at the largest allowed values", () => {
    expect(totalPricePaise(10_000_000, 50)).toBe(500_000_000);
  });
});

describe("canCancel", () => {
  it("should allow a confirmed booking before the event starts", () => {
    expect(canCancel({ status: "CONFIRMED" }, { startsAt: FUTURE }, NOW)).toBe(true);
  });

  it("should refuse once the event has started", () => {
    expect(canCancel({ status: "CONFIRMED" }, { startsAt: PAST }, NOW)).toBe(false);
  });

  it("should refuse at the exact start time", () => {
    expect(canCancel({ status: "CONFIRMED" }, { startsAt: NOW }, NOW)).toBe(false);
  });

  it("should close cancellation 5 hours before the start, to the millisecond", () => {
    const FIVE_HOURS = 5 * 3_600_000;
    const startsAt = (ms: number) => ({ startsAt: new Date(NOW.getTime() + ms) });
    expect({
      justBefore: canCancel({ status: "CONFIRMED" }, startsAt(FIVE_HOURS + 1), NOW),
      atCutoff: canCancel({ status: "CONFIRMED" }, startsAt(FIVE_HOURS), NOW),
      inside: canCancel({ status: "CONFIRMED" }, startsAt(FIVE_HOURS - 60_000), NOW),
    }).toEqual({ justBefore: true, atCutoff: false, inside: false });
  });

  it("should refuse a booking whose ticket was already scanned at the door", () => {
    expect(canCancel({ status: "CONFIRMED", checkedInAt: NOW }, { startsAt: FUTURE }, NOW)).toBe(false);
  });

  it.each(["CANCELLED", "EXPIRED", "RELEASED", "HELD"] as const)(
    "should refuse a %s booking",
    (status) => {
      expect(canCancel({ status }, { startsAt: FUTURE }, NOW)).toBe(false);
    },
  );
});
