import { type Pool, withTransaction } from "@repo/db";
import { BookingRepository } from "../repositories/booking.repository.js";
import { EventRepository } from "../repositories/event.repository.js";
import { expireLapsedHolds } from "../services/hold-expiry.js";

const EVENTS_PER_RUN = 100;

/**
 * Background safety net (every 30 s) for holds nobody touched. Correctness
 * does not depend on it: confirm checks expires_at itself and booking sweeps
 * its own event inline. One short transaction per event keeps locks brief.
 * Returns how many holds this call expired.
 */
export async function sweepExpiredHolds(pool: Pool, now: Date): Promise<number> {
  const eventIds = await new BookingRepository(pool).eventsWithLapsedHolds(now, EVENTS_PER_RUN);
  let total = 0;
  for (const eventId of eventIds) {
    total += await withTransaction(pool, async (client) => {
      // Waits (no SKIP LOCKED): a concurrent confirm or booking on this event
      // finishes first, then the conditional UPDATE decides who wins.
      if (!(await new EventRepository(client).lockById(eventId))) return 0;
      return expireLapsedHolds(client, eventId, now);
    });
  }
  return total;
}
