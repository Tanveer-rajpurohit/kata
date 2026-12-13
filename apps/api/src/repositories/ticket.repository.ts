import type { Pool, PoolClient } from "@repo/db";
import type { BookingStatus } from "../models/booking.model.js";

type Db = Pool | PoolClient;

export interface TicketRow {
  bookingId: string;
  eventId: string;
  status: BookingStatus;
  tickets: number;
  holderName: string;
  checkedInAt: Date | null;
  scanCount: number;
}

export interface CheckInRow {
  bookingId: string;
  holderName: string;
  tickets: number;
  checkedInAt: Date;
}

const TICKET_COLUMNS = `b.id AS "bookingId", b.event_id AS "eventId", b.status, b.tickets,
  u.name AS "holderName", b.checked_in_at AS "checkedInAt", b.scan_count AS "scanCount"`;

export class TicketRepository {
  constructor(private readonly db: Db) {}

  /** Admitted bookings for the door log, newest scan first. Bounded: a door log is read, not exported. */
  async listCheckIns(eventId: string, limit: number): Promise<CheckInRow[]> {
    const { rows } = await this.db.query<CheckInRow>(
      `SELECT b.id AS "bookingId", u.name AS "holderName", b.tickets, b.checked_in_at AS "checkedInAt"
       FROM bookings b JOIN users u ON u.id = b.user_id
       WHERE b.event_id = $1 AND b.checked_in_at IS NOT NULL
       ORDER BY b.checked_in_at DESC
       LIMIT $2`,
      [eventId, limit],
    );
    return rows;
  }

  async find(bookingId: string): Promise<TicketRow | undefined> {
    const { rows } = await this.db.query<TicketRow>(
      `SELECT ${TICKET_COLUMNS} FROM bookings b JOIN users u ON u.id = b.user_id WHERE b.id = $1`,
      [bookingId],
    );
    return rows[0];
  }

  /**
   * Booking id for the 8-character Ref printed under the QR, within one event.
   * Two bookings sharing a Ref in the same event (about 1 in 4 billion) resolve to none.
   */
  async findIdByRef(eventId: string, ref: string): Promise<string | undefined> {
    const { rows } = await this.db.query<{ id: string }>(
      `SELECT id FROM bookings WHERE event_id = $1 AND right(id::text, 8) = $2 LIMIT 2`,
      [eventId, ref.toLowerCase()],
    );
    return rows.length === 1 ? rows[0]!.id : undefined;
  }

  async findOwned(bookingId: string, userId: string): Promise<TicketRow | undefined> {
    const { rows } = await this.db.query<TicketRow>(
      `SELECT ${TICKET_COLUMNS} FROM bookings b JOIN users u ON u.id = b.user_id WHERE b.id = $1 AND b.user_id = $2`,
      [bookingId, userId],
    );
    return rows[0];
  }

  /**
   * Records a scan of a live ticket for this event: bumps scan_count and keeps the
   * first scan's time and admin. Undefined if the ticket is not live for this event.
   */
  async recordScan(bookingId: string, eventId: string, adminId: string, at: Date): Promise<TicketRow | undefined> {
    const { rows } = await this.db.query<TicketRow>(
      `UPDATE bookings AS b
          SET scan_count = b.scan_count + 1,
              checked_in_at = coalesce(b.checked_in_at, $3),
              checked_in_by = coalesce(b.checked_in_by, $4)
         FROM users u
        WHERE b.id = $1 AND b.event_id = $2 AND b.status = 'CONFIRMED'
          AND u.id = b.user_id
        RETURNING ${TICKET_COLUMNS}`,
      [bookingId, eventId, at, adminId],
    );
    return rows[0];
  }
}
