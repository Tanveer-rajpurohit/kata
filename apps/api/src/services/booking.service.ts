import { createHash } from "node:crypto";
import { type Pool, type PoolClient, withTransaction } from "@repo/db";
import { EntityType, EventLogType } from "../config/event-log-types.js";
import type { Clock } from "../lib/clock.js";
import { AppError } from "../lib/errors.js";
import type { Booking, BookingWithEvent } from "../models/booking.model.js";
import { BookingRepository } from "../repositories/booking.repository.js";
import { appendEvent } from "../repositories/event-log.repository.js";
import { EventRepository } from "../repositories/event.repository.js";
import { IdempotencyRepository } from "../repositories/idempotency.repository.js";
import { canCancel } from "./booking.rules.js";
import { expireLapsedHolds, HOLD_DURATION_MS } from "./hold-expiry.js";

const ENDPOINT = { book: "POST /api/events/:id/book", hold: "POST /api/events/:id/hold" } as const;
const CREATED = 201;

/** book = confirmed now; hold = seats reserved for HOLD_DURATION_MS, confirm later. */
export type BookMode = "book" | "hold";

export interface BookRequest {
  mode: BookMode;
  userId: string;
  eventId: string;
  tickets: number;
  idempotencyKey?: string;
}

export interface BookResult {
  status: number;
  body: { booking: Booking };
}

const eventNotFound = () => new AppError(404, "EVENT_NOT_FOUND", "Event not found");
const bookingNotFound = () => new AppError(404, "BOOKING_NOT_FOUND", "Booking not found");
const holdNotActive = () => new AppError(409, "HOLD_NOT_ACTIVE", "This booking is not an active hold");
const eventStarted = () => new AppError(409, "EVENT_STARTED", "This event has already started");
const cancellationClosed = () =>
  new AppError(409, "CANCELLATION_CLOSED", "Bookings can't be cancelled in the last 5 hours before the event");

export class BookingService {
  constructor(private readonly deps: { pool: Pool; clock: Clock }) {}

  // One transaction: claim the idempotency key, lock the event row, check the
  // rules under the lock, take the seats, write booking + audit + stored
  // response. Any failure rolls back all of it, the key included, so a retry
  // is evaluated afresh instead of replaying an error.
  book(req: BookRequest): Promise<BookResult> {
    return withTransaction(this.deps.pool, async (client) => {
      const keys = new IdempotencyRepository(client);
      if (req.idempotencyKey) {
        const claim = await keys.claim(req.userId, req.idempotencyKey, ENDPOINT[req.mode], requestHash(req));
        if (claim.kind === "mismatch") {
          throw new AppError(422, "IDEMPOTENCY_KEY_REUSED", "This Idempotency-Key was used for a different request");
        }
        if (claim.kind === "replay") return { status: claim.status, body: claim.body as BookResult["body"] };
      }

      const booking = await this.reserveSeats(client, req);
      const result = { status: CREATED, body: { booking } };
      if (req.idempotencyKey) await keys.saveResponse(req.userId, req.idempotencyKey, result.status, result.body);
      return result;
    });
  }

  cancel(bookingId: string, userId: string): Promise<Booking> {
    return withTransaction(this.deps.pool, async (client) => {
      const bookings = new BookingRepository(client);
      const found = await bookings.findOwned(bookingId, userId);
      if (!found) throw bookingNotFound();

      // Event row first (same lock order as book), then re-read the booking:
      // every status change on this event is now serialised behind us.
      const event = await new EventRepository(client).lockById(found.eventId);
      const current = await bookings.findOwned(bookingId, userId);
      if (!event || !current) throw bookingNotFound();
      if (current.status === "CANCELLED") throw new AppError(409, "ALREADY_CANCELLED", "This booking is already cancelled");
      if (current.status !== "CONFIRMED") {
        throw new AppError(409, "BOOKING_NOT_CANCELLABLE", "Only confirmed bookings can be cancelled");
      }
      if (await bookings.isCheckedIn(bookingId)) {
        throw new AppError(409, "BOOKING_CHECKED_IN", "This ticket was already used at the door");
      }
      const now = this.deps.clock.now();
      if (now.getTime() >= event.startsAt.getTime()) throw eventStarted();
      if (!canCancel(current, event, now)) throw cancellationClosed();

      const cancelled = await bookings.transition(bookingId, "CONFIRMED", "CANCELLED");
      if (!cancelled) throw new AppError(409, "ALREADY_CANCELLED", "This booking is already cancelled");
      await new EventRepository(client).returnSeats(event.id, cancelled.tickets);
      await appendEvent(client, {
        type: EventLogType.BOOKING_CANCELLED,
        entityType: EntityType.BOOKING,
        entityId: bookingId,
        actorUserId: userId,
        payload: { eventId: event.id, tickets: cancelled.tickets },
      });
      return cancelled;
    });
  }

  async listMine(userId: string, page: number, limit: number): Promise<(BookingWithEvent & { canCancel: boolean })[]> {
    const now = this.deps.clock.now();
    const rows = await new BookingRepository(this.deps.pool).listForUser(userId, page, limit);
    return rows.map((b) => ({ ...b, canCancel: canCancel(b, b.event, now) }));
  }

  /** Turns a live hold into a confirmed booking. Seats were taken at hold time. */
  confirmHold(bookingId: string, userId: string): Promise<Booking> {
    return this.changeHold(bookingId, userId, async (client, booking, now) => {
      // Checked here, not left to the sweeper: at expires_at the hold is dead
      // even if no sweep has run yet. The sweeper does the seat bookkeeping.
      if (booking.expiresAt && booking.expiresAt.getTime() <= now.getTime()) {
        throw new AppError(409, "HOLD_EXPIRED", "Your hold has expired. Please book again.");
      }
      const confirmed = await new BookingRepository(client).transition(bookingId, "HELD", "CONFIRMED");
      if (!confirmed) throw holdNotActive();
      await appendEvent(client, {
        type: EventLogType.BOOKING_CONFIRMED,
        entityType: EntityType.BOOKING,
        entityId: bookingId,
        actorUserId: userId,
        payload: { eventId: confirmed.eventId, tickets: confirmed.tickets, fromHold: true },
      });
      return confirmed;
    });
  }

  /** Gives held seats back early. */
  releaseHold(bookingId: string, userId: string): Promise<Booking> {
    return this.changeHold(bookingId, userId, async (client, booking) => {
      const released = await new BookingRepository(client).transition(bookingId, "HELD", "RELEASED");
      if (!released) throw holdNotActive();
      await new EventRepository(client).returnSeats(booking.eventId, released.tickets);
      await appendEvent(client, {
        type: EventLogType.HOLD_RELEASED,
        entityType: EntityType.BOOKING,
        entityId: bookingId,
        actorUserId: userId,
        payload: { eventId: booking.eventId, tickets: released.tickets },
      });
      return released;
    });
  }

  // Shared shape of confirm/release: owner lookup, event lock first, re-read
  // under the lock, must still be HELD.
  private changeHold(
    bookingId: string,
    userId: string,
    apply: (client: PoolClient, booking: Booking, now: Date) => Promise<Booking>,
  ): Promise<Booking> {
    return withTransaction(this.deps.pool, async (client) => {
      const bookings = new BookingRepository(client);
      const found = await bookings.findOwned(bookingId, userId);
      if (!found) throw bookingNotFound();
      await new EventRepository(client).lockById(found.eventId);
      const current = await bookings.findOwned(bookingId, userId);
      if (!current) throw bookingNotFound();
      if (current.status === "EXPIRED") throw new AppError(409, "HOLD_EXPIRED", "Your hold has expired. Please book again.");
      if (current.status !== "HELD") throw holdNotActive();
      return apply(client, current, this.deps.clock.now());
    });
  }

  private async reserveSeats(client: PoolClient, req: BookRequest): Promise<Booking> {
    const events = new EventRepository(client);
    const bookings = new BookingRepository(client);
    const now = this.deps.clock.now();

    const event = await events.lockById(req.eventId);
    if (!event) throw eventNotFound();
    if (event.startsAt.getTime() <= now.getTime()) throw eventStarted();
    // Lapsed holds on this event give their seats back before we count:
    // a sold-out event with dead holds is not really sold out.
    await expireLapsedHolds(client, event.id, now);

    // Summed under the event lock, so parallel requests from one user see each other.
    const alreadyHeld = await bookings.activeTicketsFor(event.id, req.userId);
    if (alreadyHeld + req.tickets > event.maxTicketsPerUser) {
      throw new AppError(409, "TICKET_CAP_EXCEEDED", `You can book at most ${event.maxTicketsPerUser} tickets for this event`, {
        maxTicketsPerUser: event.maxTicketsPerUser,
        alreadyBooked: alreadyHeld,
      });
    }
    const isHold = req.mode === "hold";
    if (!(await events.takeSeats(event.id, req.tickets))) {
      throw new AppError(409, "NOT_ENOUGH_SEATS", "Not enough seats left for this event", {
        seatsAvailable: event.seatsAvailable,
      });
    }

    const booking = await bookings.insert({
      userId: req.userId,
      eventId: event.id,
      tickets: req.tickets,
      unitPricePaise: event.ticketPricePaise,
      status: isHold ? "HELD" : "CONFIRMED",
      expiresAt: isHold ? new Date(now.getTime() + HOLD_DURATION_MS) : null,
    });
    await appendEvent(client, {
      type: isHold ? EventLogType.BOOKING_HELD : EventLogType.BOOKING_CONFIRMED,
      entityType: EntityType.BOOKING,
      entityId: booking.id,
      actorUserId: req.userId,
      payload: { eventId: event.id, tickets: booking.tickets, totalPricePaise: booking.totalPricePaise },
    });
    return booking;
  }
}

// Same key + same request = replay; same key + anything else = 422.
function requestHash(req: BookRequest): string {
  return createHash("sha256").update(JSON.stringify({ mode: req.mode, eventId: req.eventId, tickets: req.tickets })).digest("hex");
}
