import type { Pool, PoolClient } from "@repo/db";
import { AppError } from "../lib/errors.js";
import type { Booking, BookingStatus, BookingWithEvent, NewBooking } from "../models/booking.model.js";
import { totalPricePaise } from "../services/booking.rules.js";

type Db = Pool | PoolClient;

// total_price_paise is bigint in SQL (pg returns it as a string); the cap
// keeps it under 2^31, so the cast to int is exact.
const BOOKING_COLUMNS = `b.id, b.event_id AS "eventId", b.tickets, b.unit_price_paise AS "unitPricePaise",
  b.total_price_paise::int AS "totalPricePaise", b.status, b.expires_at AS "expiresAt", b.created_at AS "createdAt"`;

const ACTIVE_STATUSES = ["HELD", "CONFIRMED"];

export class BookingRepository {
  constructor(private readonly db: Db) {}

  async insert(booking: NewBooking): Promise<Booking> {
    try {
      return await this.insertRow(booking);
    } catch (err) {
      const { code, constraint } = (err ?? {}) as { code?: unknown; constraint?: unknown };
      if (code === "23505" && constraint === "bookings_one_live_hold_uq") {
        throw new AppError(409, "HOLD_ALREADY_ACTIVE", "You already have seats on hold for this event");
      }
      throw err;
    }
  }

  private async insertRow(booking: NewBooking): Promise<Booking> {
    const { rows } = await this.db.query<Booking>(
      `INSERT INTO bookings AS b (user_id, event_id, tickets, unit_price_paise, total_price_paise, status, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${BOOKING_COLUMNS}`,
      [booking.userId, booking.eventId, booking.tickets, booking.unitPricePaise,
       totalPricePaise(booking.unitPricePaise, booking.tickets), booking.status, booking.expiresAt],
    );
    return rows[0]!;
  }

  /** Tickets this user already holds or owns for the event (index-only via bookings_active_event_user_idx). */
  async activeTicketsFor(eventId: string, userId: string): Promise<number> {
    const { rows } = await this.db.query<{ n: number }>(
      `SELECT coalesce(sum(tickets), 0)::int AS n FROM bookings
        WHERE event_id = $1 AND user_id = $2 AND status = ANY($3::booking_status[])`,
      [eventId, userId, ACTIVE_STATUSES],
    );
    return rows[0]!.n;
  }

  /** Scoped to the owner: someone else's booking looks exactly like a missing one. */
  async findOwned(id: string, userId: string): Promise<Booking | undefined> {
    const { rows } = await this.db.query<Booking>(
      `SELECT ${BOOKING_COLUMNS} FROM bookings b WHERE b.id = $1 AND b.user_id = $2`,
      [id, userId],
    );
    return rows[0];
  }

  async isCheckedIn(id: string): Promise<boolean> {
    const { rows } = await this.db.query<{ checked: boolean }>(
      `SELECT checked_in_at IS NOT NULL AS checked FROM bookings WHERE id = $1`,
      [id],
    );
    return rows[0]?.checked ?? false;
  }

  /** Conditional transition: returns undefined if the status was not `from` any more. */
  async transition(id: string, from: BookingStatus, to: BookingStatus): Promise<Booking | undefined> {
    const { rows } = await this.db.query<Booking>(
      `UPDATE bookings AS b SET status = $3, expires_at = NULL
        WHERE b.id = $1 AND b.status = $2 RETURNING ${BOOKING_COLUMNS}`,
      [id, from, to],
    );
    return rows[0];
  }

  async expireLapsedHolds(eventId: string, now: Date): Promise<{ id: string; tickets: number }[]> {
    const { rows } = await this.db.query<{ id: string; tickets: number }>(
      `UPDATE bookings SET status = 'EXPIRED', expires_at = NULL
        WHERE event_id = $1 AND status = 'HELD' AND expires_at <= $2
        RETURNING id, tickets`,
      [eventId, now],
    );
    return rows;
  }

  /** Uses bookings_held_expires_idx (partial on status = 'HELD'). */
  async eventsWithLapsedHolds(now: Date, limit: number): Promise<string[]> {
    const { rows } = await this.db.query<{ eventId: string }>(
      `SELECT DISTINCT event_id AS "eventId" FROM bookings
        WHERE status = 'HELD' AND expires_at <= $1 LIMIT $2`,
      [now, limit],
    );
    return rows.map((r) => r.eventId);
  }

  async listForUser(userId: string, page: number, limit: number): Promise<BookingWithEvent[]> {
    const { rows } = await this.db.query<BookingWithEvent>(
      `SELECT ${BOOKING_COLUMNS}, b.checked_in_at AS "checkedInAt",
              json_build_object('id', e.id, 'name', e.name, 'venue', e.venue, 'startsAt', e.starts_at) AS event
         FROM bookings b JOIN events e ON e.id = b.event_id
        WHERE b.user_id = $1
        ORDER BY b.created_at DESC, b.id DESC
        LIMIT $2 OFFSET $3`,
      [userId, limit, (page - 1) * limit],
    );
    // json_build_object returns startsAt as text; normalise to Date like every other timestamp.
    return rows.map((r) => ({ ...r, event: { ...r.event, startsAt: new Date(r.event.startsAt) } }));
  }
}
