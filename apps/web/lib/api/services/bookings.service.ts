import { newIdempotencyKey, request } from "../client";
import type { BookingResponse, BookTicketsRequest, MyBooking, MyBookingsQuery, Page, Uuid } from "../types";

const bookingPath = (id: Uuid) => `/api/bookings/${encodeURIComponent(id)}` as const;

/**
 * Pass the same idempotencyKey when retrying one user action (a timeout, a
 * double tap): the server returns the first result instead of booking twice.
 */
const reserve = (mode: "book" | "hold") => (eventId: Uuid, input: BookTicketsRequest, idempotencyKey = newIdempotencyKey()) =>
  request<BookingResponse>("POST", `/api/events/${encodeURIComponent(eventId)}/${mode}`, {
    body: input,
    headers: { "Idempotency-Key": idempotencyKey },
  });

export const bookingsService = {
  /** POST /api/events/:id/book (201, CONFIRMED now). */
  book: reserve("book"),

  /** POST /api/events/:id/hold (201, HELD for 5 minutes; see booking.expiresAt). */
  hold: reserve("hold"),

  /** POST /api/bookings/:id/confirm: turns a live hold into a confirmed booking. */
  confirm: (id: Uuid) => request<BookingResponse>("POST", `${bookingPath(id)}/confirm`),

  /** POST /api/bookings/:id/release: gives held seats back early. */
  release: (id: Uuid) => request<BookingResponse>("POST", `${bookingPath(id)}/release`),

  /** POST /api/bookings/:id/cancel: confirmed, before the event starts, not yet scanned. */
  cancel: (id: Uuid) => request<BookingResponse>("POST", `${bookingPath(id)}/cancel`),

  /** GET /api/bookings/me: newest first. */
  mine: (query: MyBookingsQuery = {}, signal?: AbortSignal) =>
    request<Page<MyBooking>>("GET", "/api/bookings/me", { query: { ...query }, signal }),
};
