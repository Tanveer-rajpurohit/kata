import type { PoolClient } from "@repo/db";
import type { EntityType, EventLogType } from "../config/event-log-types.js";

export interface LogEntry {
  type: EventLogType;
  entityType: EntityType;
  entityId: string;
  actorUserId?: string;
  payload?: object;
}

// Written in the caller's transaction (outbox): the row exists iff the change committed.
export async function appendEvent(client: PoolClient, entry: LogEntry): Promise<void> {
  await client.query(
    `INSERT INTO event_log (type, entity_type, entity_id, actor_user_id, payload) VALUES ($1, $2, $3, $4, $5)`,
    [entry.type, entry.entityType, entry.entityId, entry.actorUserId ?? null, entry.payload ?? {}],
  );
}
