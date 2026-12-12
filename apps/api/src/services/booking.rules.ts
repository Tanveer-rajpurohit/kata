import type { BookingStatus } from "../models/booking.model.js";

// Pure rules: no I/O, so they are unit-tested directly and reused by the
// service (enforcement) and the my-bookings list (canCancel flag).
export { bookTicketsSchema } from "../validators/booking.validator.js";

/** Integer paise: max 10,000,000 x 50 = 5e8, far inside Number's exact range. */
export function totalPricePaise(unitPricePaise: number, tickets: number): number {
  return unitPricePaise * tickets;
}

/** Venues need a firm headcount: cancelling closes this long before the start. */
export const CANCELLATION_CUTOFF_MS = 5 * 60 * 60 * 1000;

/** Confirmed, not scanned at the door, and more than 5 hours before the start. */
export function canCancel(
  booking: { status: BookingStatus; checkedInAt?: Date | null },
  event: { startsAt: Date },
  now: Date,
): boolean {
  return (
    booking.status === "CONFIRMED" &&
    !booking.checkedInAt &&
    now.getTime() < event.startsAt.getTime() - CANCELLATION_CUTOFF_MS
  );
}
