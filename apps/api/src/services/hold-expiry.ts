import type { PoolClient } from "@repo/db";
import { EntityType, EventLogType } from "../config/event-log-types.js";
import { BookingRepository } from "../repositories/booking.repository.js";
import { appendEvent } from "../repositories/event-log.repository.js";
import { EventRepository } from "../repositories/event.repository.js";

export const HOLD_DURATION_MS = 5 * 60_000;

/**
 * Expires this event's lapsed holds and returns their seats.
 * Caller MUST already hold the event row lock (lock order: event first), so
 * each hold flips HELD -> EXPIRED exactly once however many sweepers run.
 */
export async function expireLapsedHolds(client: PoolClient, eventId: string, now: Date): Promise<number> {
  const expired = await new BookingRepository(client).expireLapsedHolds(eventId, now);
  const seats = expired.reduce((sum, b) => sum + b.tickets, 0);
  if (seats > 0) await new EventRepository(client).returnSeats(eventId, seats);
  for (const b of expired) {
    await appendEvent(client, {
      type: EventLogType.HOLD_EXPIRED,
      entityType: EntityType.BOOKING,
      entityId: b.id,
      payload: { eventId, tickets: b.tickets },
    });
  }
  return expired.length;
}
