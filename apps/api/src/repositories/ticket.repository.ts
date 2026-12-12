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
}

const TICKET_COLUMNS = `b.id AS "bookingId", b.event_id AS "eventId", b.status, b.tickets,
  u.name AS "holderName", b.checked_in_at AS "checkedInAt"`;

export class TicketRepository {
  constructor(private readonly db: Db) {}

  async find(bookingId: string): Promise<TicketRow | undefined> {
    const { rows } = await this.db.query<TicketRow>(
      `SELECT ${TICKET_COLUMNS} FROM bookings b JOIN users u ON u.id = b.user_id WHERE b.id = $1`,
      [bookingId],
    );
    return rows[0];
  }

  async findOwned(bookingId: string, userId: string): Promise<TicketRow | undefined> {
    const { rows } = await this.db.query<TicketRow>(
      `SELECT ${TICKET_COLUMNS} FROM bookings b JOIN users u ON u.id = b.user_id WHERE b.id = $1 AND b.user_id = $2`,
      [bookingId, userId],
    );
    return rows[0];
  }

  /** Admits once: returns undefined if the ticket is not a live, unused ticket for this event. */
  async checkIn(bookingId: string, eventId: string, adminId: string, at: Date): Promise<TicketRow | undefined> {
    const { rows } = await this.db.query<TicketRow>(
      `UPDATE bookings AS b SET checked_in_at = $3, checked_in_by = $4
         FROM users u
        WHERE b.id = $1 AND b.event_id = $2 AND b.status = 'CONFIRMED' AND b.checked_in_at IS NULL
          AND u.id = b.user_id
        RETURNING ${TICKET_COLUMNS}`,
      [bookingId, eventId, at, adminId],
    );
    return rows[0];
  }
}
