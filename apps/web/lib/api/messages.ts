import type { ApiError } from "./query";
import type { ApiErrorCode } from "./types";

/**
 * What to tell a person for each API error. Keyed by code, never by the
 * server's message, so copy changes here don't need an API release.
 */
const COPY: Partial<Record<ApiErrorCode, string>> = {
  NETWORK_ERROR: "Can't reach Kata right now. Check your connection and try again.",
  INVALID_CREDENTIALS: "That email and password don't match. Try again or reset your password.",
  EMAIL_TAKEN: "There's already an account with that email. Log in instead?",
  UNAUTHENTICATED: "Your session ended. Log in again to carry on.",
  FORBIDDEN: "You don't have access to that.",
  INVALID_RESET_TOKEN: "This reset link has expired or was already used. Ask for a new one.",
  RATE_LIMITED: "Too many tries. Wait a moment and try again.",
  EVENT_NOT_FOUND: "This event isn't on sale any more.",
  EVENT_STARTED: "This event has already started.",
  EVENT_CODE_TAKEN: "Another event already uses that code.",
  EVENT_HAS_BOOKINGS: "People have tickets for this event, so it can't be deleted.",
  EVENT_MODIFIED: "Someone else saved this event first. Reload to see their changes.",
  NOT_ENOUGH_SEATS: "Not enough seats left for that many tickets.",
  TICKET_CAP_EXCEEDED: "That's more than the per-person limit for this event, counting tickets you already have.",
  HOLD_ALREADY_ACTIVE: "You already have seats held for this event. Confirm or release them in My tickets.",
  HOLD_EXPIRED: "The hold ran out and the seats went back on sale.",
  HOLD_NOT_ACTIVE: "This hold is no longer active.",
  ALREADY_CANCELLED: "This booking was already cancelled.",
  BOOKING_NOT_CANCELLABLE: "This booking can't be cancelled.",
  BOOKING_CHECKED_IN: "This ticket was already scanned at the door, so it can't be cancelled.",
  CANCELLATION_CLOSED: "Cancelling closes 5 hours before the event starts.",
  BOOKING_NOT_FOUND: "We couldn't find that booking.",
  TICKET_NOT_AVAILABLE: "Confirm the booking first. Held seats don't have a ticket yet.",
  UNSUPPORTED_IMAGE: "Use a JPEG, PNG or WebP photo.",
  STORAGE_UNAVAILABLE: "Photos can't be uploaded right now. Save the event without one and add it later.",
  PAYLOAD_TOO_LARGE: "That file is too big. Photos can be up to 5 MB.",
  DB_UNAVAILABLE: "Kata is busy right now. Try again in a moment.",
};

export function errorMessage(error: ApiError | undefined, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;
  if (error.code === "RATE_LIMITED") return COPY.RATE_LIMITED!;
  return COPY[error.code] ?? fallback;
}
