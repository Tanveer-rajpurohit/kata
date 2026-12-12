import { randomUUID } from "node:crypto";
import { type Pool, withTransaction } from "@repo/db";
import { EntityType, EventLogType } from "../config/event-log-types.js";
import type { Clock } from "../lib/clock.js";
import { AppError } from "../lib/errors.js";
import type { Event, EventChanges, EventSearch, NewEvent } from "../models/event.model.js";
import { appendEvent } from "../repositories/event-log.repository.js";
import { EventRepository } from "../repositories/event.repository.js";
import { detectImage, type ImageType } from "../lib/image-type.js";
import type { ObjectStorage } from "../lib/storage/object-storage.js";

const notFound = () => new AppError(404, "EVENT_NOT_FOUND", "Event not found");
const startsInPast = () =>
  new AppError(400, "VALIDATION_FAILED", "Request validation failed", [
    { field: "startsAt", message: "must be in the future" },
  ]);

export class EventService {
  constructor(private readonly deps: { pool: Pool; clock: Clock; storage?: ObjectStorage }) {}

  /**
   * Stores the photo, then points the event at it. The event is checked first
   * so a bad id uploads nothing; a stale object left by a later failure is
   * harmless (unique key, never referenced).
   */
  async setImage(id: string, body: Buffer, declaredType: string): Promise<Event> {
    const { storage } = this.deps;
    if (!storage) throw new AppError(503, "STORAGE_UNAVAILABLE", "Photo uploads are not configured");
    const type: ImageType | undefined = detectImage(body);
    if (!type || type.mime !== declaredType) {
      throw new AppError(415, "UNSUPPORTED_IMAGE", "Upload a JPEG, PNG or WebP image");
    }
    const events = new EventRepository(this.deps.pool);
    if (!(await events.findById(id))) throw notFound();
    const key = `events/${id}/${randomUUID()}.${type.ext}`;
    await storage.put(key, body, type.mime);
    const event = await events.setImageUrl(id, storage.publicUrl(key));
    if (!event) throw notFound();
    return event;
  }

  async create(input: NewEvent, adminId: string): Promise<Event> {
    if (input.startsAt <= this.deps.clock.now()) throw startsInPast();
    return withTransaction(this.deps.pool, async (client) => {
      const event = await new EventRepository(client).insert(input, adminId);
      await appendEvent(client, {
        type: EventLogType.EVENT_CREATED,
        entityType: EntityType.EVENT,
        entityId: event.id,
        actorUserId: adminId,
        payload: { eventCode: event.eventCode, capacity: event.capacity },
      });
      return event;
    });
  }

  async update(id: string, version: number, changes: EventChanges, adminId: string): Promise<Event> {
    if (changes.startsAt && changes.startsAt <= this.deps.clock.now()) throw startsInPast();
    return withTransaction(this.deps.pool, async (client) => {
      const events = new EventRepository(client);
      const updated = await events.updateIfVersion(id, version, changes);
      if (!updated) {
        // Tell "gone" apart from "someone edited it first".
        if (!(await events.findById(id))) throw notFound();
        throw new AppError(409, "EVENT_MODIFIED", "The event was changed by someone else. Reload and try again.");
      }
      await appendEvent(client, {
        type: EventLogType.EVENT_UPDATED,
        entityType: EntityType.EVENT,
        entityId: id,
        actorUserId: adminId,
        payload: { changed: Object.keys(changes), version: updated.version },
      });
      return updated;
    });
  }

  async remove(id: string, adminId: string): Promise<void> {
    await withTransaction(this.deps.pool, async (client) => {
      const events = new EventRepository(client);
      if (!(await events.lockById(id))) throw notFound();
      if (await events.hasActiveBookings(id)) {
        throw new AppError(409, "EVENT_HAS_BOOKINGS", "Cancel the active bookings before deleting this event");
      }
      await events.softDelete(id, this.deps.clock.now());
      await appendEvent(client, {
        type: EventLogType.EVENT_DELETED,
        entityType: EntityType.EVENT,
        entityId: id,
        actorUserId: adminId,
      });
    });
  }

  async addSeats(id: string, seats: number, adminId: string): Promise<Event> {
    return withTransaction(this.deps.pool, async (client) => {
      const event = await new EventRepository(client).addSeats(id, seats);
      if (!event) throw notFound();
      await appendEvent(client, {
        type: EventLogType.SEATS_ADDED,
        entityType: EntityType.EVENT,
        entityId: id,
        actorUserId: adminId,
        payload: { seats },
      });
      return event;
    });
  }

  async get(id: string): Promise<Event> {
    const event = await new EventRepository(this.deps.pool).findById(id);
    if (!event) throw notFound();
    return event;
  }

  search(filters: EventSearch): Promise<Event[]> {
    return new EventRepository(this.deps.pool).search(filters, this.deps.clock.now());
  }
}
