import { z } from "zod";

// Same cap as bookings.tickets CHECK; the per-event cap is enforced in the service.
const MAX_TICKETS_PER_BOOKING = 50;
const MAX_PAGE_SIZE = 50;
const DEFAULT_PAGE_SIZE = 20;

export const bookTicketsSchema = z.strictObject({
  tickets: z.int().min(1).max(MAX_TICKETS_PER_BOOKING),
});

export const bookingIdSchema = z.strictObject({ id: z.uuid() });

// Matches idempotency_keys.key CHECK (8-128) and keeps it header-safe.
export const idempotencyKeySchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{8,128}$/, "8-128 letters, digits, dashes or underscores");

export const myBookingsQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

// Shape only; authenticity is the MAC check in lib/ticket-code.ts.
export const checkInSchema = z.strictObject({ code: z.string().trim().min(1).max(200) });
