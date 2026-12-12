export const BOOKING_STATUSES = ["HELD", "CONFIRMED", "CANCELLED", "RELEASED", "EXPIRED"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export interface Booking {
  id: string;
  eventId: string;
  tickets: number;
  unitPricePaise: number;
  totalPricePaise: number;
  status: BookingStatus;
  expiresAt: Date | null;
  createdAt: Date;
}

export interface NewBooking {
  userId: string;
  eventId: string;
  tickets: number;
  unitPricePaise: number;
  status: BookingStatus;
  expiresAt: Date | null;
}

/** A row of "my bookings": the booking plus what the user needs to recognise it. */
export interface BookingWithEvent extends Booking {
  /** First door scan; a scanned booking can't be cancelled. */
  checkedInAt: Date | null;
  event: { id: string; name: string; venue: string; startsAt: Date };
}
