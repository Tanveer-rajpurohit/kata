import { request } from "../client";
import type { CheckInRequest, CheckInResponse, EntryLogResponse, TicketResponse, Uuid } from "../types";

export const ticketsService = {
  /** GET /api/bookings/:id/ticket (owner). TICKET_NOT_AVAILABLE while only held. Works after scanning too. */
  get: (bookingId: Uuid, signal?: AbortSignal) =>
    request<TicketResponse>("GET", `/api/bookings/${encodeURIComponent(bookingId)}/ticket`, { signal }),

  /**
   * POST /api/events/:id/check-in (admin). Every scan of a live ticket admits;
   * checkIn.isFirstScan false means re-entry. Errors: TICKET_NOT_FOUND,
   * TICKET_WRONG_EVENT, TICKET_NOT_VALID.
   */
  checkIn: (eventId: Uuid, input: CheckInRequest) =>
    request<CheckInResponse>("POST", `/api/events/${encodeURIComponent(eventId)}/check-in`, { body: input }),

  /** GET /api/events/:id/check-ins (admin): who came in, newest first. */
  entries: (eventId: Uuid, signal?: AbortSignal) =>
    request<EntryLogResponse>("GET", `/api/events/${encodeURIComponent(eventId)}/check-ins`, { signal }),
};
