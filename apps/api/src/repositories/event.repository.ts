import type { Pool, PoolClient } from "@repo/db";
import { escapeLike } from "../lib/escape-like.js";
import { AppError } from "../lib/errors.js";
import type { Event, EventChanges, EventSearch, NewEvent } from "../models/event.model.js";

type Db = Pool | PoolClient;

const EVENT_COLUMNS = `id, event_code AS "eventCode", name, venue, category, starts_at AS "startsAt",
  ticket_price_paise AS "ticketPricePaise", capacity, seats_available AS "seatsAvailable",
  max_tickets_per_user AS "maxTicketsPerUser", version, image_url AS "imageUrl", created_at AS "createdAt", updated_at AS "updatedAt"`;

// Whitelist: only these keys ever become column names in a dynamic UPDATE.
const UPDATABLE_COLUMNS: Record<keyof EventChanges, string> = {
  eventCode: "event_code",
  name: "name",
  venue: "venue",
  category: "category",
  startsAt: "starts_at",
  ticketPricePaise: "ticket_price_paise",
  maxTicketsPerUser: "max_tickets_per_user",
};

const ACTIVE_BOOKING_STATUSES = ["HELD", "CONFIRMED"];

export class EventRepository {
  constructor(private readonly db: Db) {}

  async insert(event: NewEvent, createdBy: string): Promise<Event> {
    return mapConstraintErrors(async () => {
      const { rows } = await this.db.query<Event>(
        `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price_paise,
                             capacity, seats_available, max_tickets_per_user, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $7, $8, $9) RETURNING ${EVENT_COLUMNS}`,
        [event.eventCode, event.name, event.venue, event.category, event.startsAt,
         event.ticketPricePaise, event.capacity, event.maxTicketsPerUser, createdBy],
      );
      return rows[0]!;
    });
  }

  async findById(id: string): Promise<Event | undefined> {
    const { rows } = await this.db.query<Event>(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 AND deleted_at IS NULL`,
      [id],
    );
    return rows[0];
  }

  /** The photo is not an edit of the event's terms, so version stays put. */
  async setImageUrl(id: string, imageUrl: string): Promise<Event | undefined> {
    const { rows } = await this.db.query<Event>(
      `UPDATE events SET image_url = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING ${EVENT_COLUMNS}`,
      [id, imageUrl],
    );
    return rows[0];
  }

  /** Optimistic lock: matches only if nobody else bumped the version first. */
  async updateIfVersion(id: string, version: number, changes: EventChanges): Promise<Event | undefined> {
    const keys = (Object.keys(changes) as (keyof EventChanges)[]).filter((k) => changes[k] !== undefined);
    const sets = keys.map((k, i) => `${UPDATABLE_COLUMNS[k]} = $${i + 3}`);
    sets.push("version = version + 1");
    return mapConstraintErrors(async () => {
      const { rows } = await this.db.query<Event>(
        `UPDATE events SET ${sets.join(", ")}
          WHERE id = $1 AND version = $2 AND deleted_at IS NULL RETURNING ${EVENT_COLUMNS}`,
        [id, version, ...keys.map((k) => changes[k])],
      );
      return rows[0];
    });
  }

  // Seats and capacity move together, so the capacity invariant
  // (capacity - seats = tickets held or sold) survives concurrent bookings.
  async addSeats(id: string, seats: number): Promise<Event | undefined> {
    return mapConstraintErrors(async () => {
      const { rows } = await this.db.query<Event>(
        `UPDATE events SET seats_available = seats_available + $2, capacity = capacity + $2
          WHERE id = $1 AND deleted_at IS NULL RETURNING ${EVENT_COLUMNS}`,
        [id, seats],
      );
      return rows[0];
    });
  }

  // Lock order everywhere (book, cancel, delete, sweeper): event row first,
  // then bookings. One order means no deadlocks between those paths.
  async lockById(id: string): Promise<Event | undefined> {
    const { rows } = await this.db.query<Event>(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
      [id],
    );
    return rows[0];
  }

  /** Conditional even under the row lock: the CHECK (seats >= 0) is the last guard, this is the first. */
  async takeSeats(id: string, tickets: number): Promise<boolean> {
    const { rowCount } = await this.db.query(
      "UPDATE events SET seats_available = seats_available - $2 WHERE id = $1 AND seats_available >= $2",
      [id, tickets],
    );
    return rowCount === 1;
  }

  async returnSeats(id: string, tickets: number): Promise<void> {
    await this.db.query("UPDATE events SET seats_available = seats_available + $2 WHERE id = $1", [id, tickets]);
  }

  async hasActiveBookings(id: string): Promise<boolean> {
    const { rows } = await this.db.query(
      "SELECT 1 FROM bookings WHERE event_id = $1 AND status = ANY($2::booking_status[]) LIMIT 1",
      [id, ACTIVE_BOOKING_STATUSES],
    );
    return rows.length > 0;
  }

  async softDelete(id: string, now: Date): Promise<void> {
    await this.db.query("UPDATE events SET deleted_at = $2 WHERE id = $1", [id, now]);
  }

  // Every condition is a fixed SQL fragment with a numbered parameter: no
  // user text is ever concatenated into the statement.
  async search(filters: EventSearch, now: Date): Promise<Event[]> {
    const where = ["deleted_at IS NULL"];
    const params: unknown[] = [];
    const add = (sql: (n: string) => string, value: unknown) => {
      params.push(value);
      where.push(sql(`$${params.length}`));
    };

    // No date range means "what can I still go to".
    if (!filters.from && !filters.to) add((p) => `starts_at > ${p}`, now);
    if (filters.from) add((p) => `starts_at >= ${p}`, filters.from);
    if (filters.to) add((p) => `starts_at <= ${p}`, filters.to);
    if (filters.q) add((p) => `name ILIKE '%' || ${p} || '%' ESCAPE '\\'`, escapeLike(filters.q));
    if (filters.venue) add((p) => `venue ILIKE '%' || ${p} || '%' ESCAPE '\\'`, escapeLike(filters.venue));
    if (filters.category) add((p) => `category = ${p}`, filters.category);
    if (filters.minPrice !== undefined) add((p) => `ticket_price_paise >= ${p}`, filters.minPrice);
    if (filters.maxPrice !== undefined) add((p) => `ticket_price_paise <= ${p}`, filters.maxPrice);

    params.push(filters.limit, (filters.page - 1) * filters.limit);
    const { rows } = await this.db.query<Event>(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE ${where.join(" AND ")}
        ORDER BY starts_at, id LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return rows;
  }
}

const UNIQUE_VIOLATION = "23505";
const CHECK_VIOLATION = "23514";

async function mapConstraintErrors<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (err) {
    const { code, constraint } = (err ?? {}) as { code?: unknown; constraint?: unknown };
    if (code === UNIQUE_VIOLATION && constraint === "events_event_code_lower_uq") {
      throw new AppError(409, "EVENT_CODE_TAKEN", "Another event already uses this code");
    }
    if (code === CHECK_VIOLATION && constraint === "events_capacity_check") {
      throw new AppError(400, "VALIDATION_FAILED", "Capacity would exceed the maximum", [
        { field: "seats", message: "capacity would exceed 100000" },
      ]);
    }
    throw err;
  }
}
