"use client";

import { newIdempotencyKey } from "../client";
import { useApiList, useApiMutation } from "../query";
import { bookingsService } from "../services/bookings.service";
import type { BookTicketsRequest, MyBooking, Uuid } from "../types";
import { EVENT, EVENTS } from "./events";

const MY_LIMIT = 50;
export const BOOKINGS = "bookings";

/** GET /api/bookings/me, newest first. key null while signed out. */
export function useMyBookings(enabled: boolean) {
  // Live: a hold can expire on the server, or a scan can land while this is open.
  return useApiList<MyBooking>(
    enabled ? [BOOKINGS, "me"] : null,
    (page, signal) => bookingsService.mine({ page, limit: MY_LIMIT }, signal),
    { live: true },
  );
}

// Every booking write moves seats, so event lists and details refetch too.
const touches = [BOOKINGS, EVENTS, EVENT];

interface ReserveInput {
  eventId: Uuid;
  input: BookTicketsRequest;
  /** Same key on a retry of the same tap; a fresh one per new attempt. */
  idempotencyKey?: string;
}

export const useBook = () =>
  useApiMutation(({ eventId, input, idempotencyKey }: ReserveInput) => bookingsService.book(eventId, input, idempotencyKey ?? newIdempotencyKey()), {
    invalidates: touches,
  });

export const useHold = () =>
  useApiMutation(({ eventId, input, idempotencyKey }: ReserveInput) => bookingsService.hold(eventId, input, idempotencyKey ?? newIdempotencyKey()), {
    invalidates: touches,
  });

export const useConfirmHold = () => useApiMutation((id: Uuid) => bookingsService.confirm(id), { invalidates: touches });
export const useReleaseHold = () => useApiMutation((id: Uuid) => bookingsService.release(id), { invalidates: touches });
export const useCancelBooking = () => useApiMutation((id: Uuid) => bookingsService.cancel(id), { invalidates: touches });
