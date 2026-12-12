import { type Pool, withTransaction } from "@repo/db";
import { EntityType, EventLogType } from "../config/event-log-types.js";
import type { Clock } from "../lib/clock.js";
import { AppError } from "../lib/errors.js";
import { signTicketCode, verifyTicketCode } from "../lib/ticket-code.js";
import { appendEvent } from "../repositories/event-log.repository.js";
import { TicketRepository, type TicketRow } from "../repositories/ticket.repository.js";

export interface Ticket {
  bookingId: string;
  eventId: string;
  holderName: string;
  code: string;
  tickets: number;
  checkedInAt: Date | null;
}

export interface CheckIn {
  bookingId: string;
  tickets: number;
  holderName: string;
  /** Time of the first scan; unchanged by re-entry scans. */
  checkedInAt: Date;
  /** False on re-entry: the admin is told, the guest is still let in. */
  isFirstScan: boolean;
  scanCount: number;
}

// One message for "no such ticket" and "forged ticket": a scanner learns nothing by guessing.
const ticketNotFound = () => new AppError(404, "TICKET_NOT_FOUND", "This QR code is not a Kata ticket");

export class TicketService {
  constructor(private readonly deps: { pool: Pool; clock: Clock; secret: string }) {}

  /** The owner's QR code. Only confirmed bookings have one: a hold is not a ticket yet. */
  async forOwner(bookingId: string, userId: string): Promise<Ticket> {
    const row = await new TicketRepository(this.deps.pool).findOwned(bookingId, userId);
    if (!row) throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found");
    if (row.status !== "CONFIRMED") {
      throw new AppError(409, "TICKET_NOT_AVAILABLE", "Only confirmed bookings have a ticket");
    }
    return {
      bookingId: row.bookingId,
      eventId: row.eventId,
      holderName: row.holderName,
      code: signTicketCode(row.bookingId, this.deps.secret),
      tickets: row.tickets,
      checkedInAt: row.checkedInAt,
    };
  }

  /**
   * Door scan. Every scan of a live ticket admits (re-entry is fine); the single
   * UPDATE under the row lock makes exactly one of them the first scan.
   */
  checkIn(eventId: string, code: string, adminId: string): Promise<CheckIn> {
    const bookingId = verifyTicketCode(code, this.deps.secret);
    if (!bookingId) return Promise.reject(ticketNotFound());

    return withTransaction(this.deps.pool, async (client) => {
      const tickets = new TicketRepository(client);
      const scanned = await tickets.recordScan(bookingId, eventId, adminId, this.deps.clock.now());
      if (scanned) {
        await appendEvent(client, {
          type: EventLogType.TICKET_CHECKED_IN,
          entityType: EntityType.BOOKING,
          entityId: bookingId,
          actorUserId: adminId,
          payload: { eventId, tickets: scanned.tickets, scan: scanned.scanCount },
        });
        return toCheckIn(scanned);
      }

      const row = await tickets.find(bookingId);
      if (!row) throw ticketNotFound();
      if (row.eventId !== eventId) throw new AppError(409, "TICKET_WRONG_EVENT", "This ticket is for a different event");
      throw new AppError(409, "TICKET_NOT_VALID", "This ticket is no longer valid", { status: row.status });
    });
  }
}

const toCheckIn = (row: TicketRow): CheckIn => ({
  bookingId: row.bookingId,
  tickets: row.tickets,
  holderName: row.holderName,
  checkedInAt: row.checkedInAt!,
  isFirstScan: row.scanCount === 1,
  scanCount: row.scanCount,
});
