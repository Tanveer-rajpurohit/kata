"use client";

import { useApiMutation, useApiQuery } from "../query";
import { ticketsService } from "../services/tickets.service";
import type { Uuid } from "../types";

/** GET /api/bookings/:id/ticket. The code never changes, so it stays fresh for the session. */
export function useTicket(bookingId: Uuid | null) {
  const query = useApiQuery(bookingId ? ["ticket", bookingId] : null, (signal) => ticketsService.get(bookingId!, signal), {
    staleMs: Number.POSITIVE_INFINITY,
  });
  return { ...query, data: query.data?.ticket };
}

/** POST /api/events/:id/check-in. Scans are not cached: each one is a fresh answer. */
export const useCheckIn = (eventId: Uuid) => useApiMutation((code: string) => ticketsService.checkIn(eventId, { code }));

/** GET /api/events/:id/check-ins. Live: the door keeps admitting people while the page is open. */
export const useEntryLog = (eventId: Uuid) =>
  useApiQuery(["entries", eventId], (signal) => ticketsService.entries(eventId, signal), { live: true });
