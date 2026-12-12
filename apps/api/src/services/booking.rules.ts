import type { BookingStatus } from "../models/booking.model.js";

// Pure rules: no I/O, so they are unit-tested directly and reused by the
// service (enforcement) and the my-bookings list (canCancel flag).
export { bookTicketsSchema } from "../validators/booking.validator.js";

/** Integer paise: max 10,000,000 x 50 = 5e8, far inside Number's exact range. */
export function totalPricePaise(unitPricePaise: number, tickets: number): number {
  return unitPricePaise * tickets;
}

/** Only a confirmed booking, strictly before the event starts. */
export function canCancel(booking: { status: BookingStatus }, event: { startsAt: Date }, now: Date): boolean {
  return booking.status === "CONFIRMED" && now.getTime() < event.startsAt.getTime();
}
