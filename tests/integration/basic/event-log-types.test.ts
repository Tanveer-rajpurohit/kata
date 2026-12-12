import { afterAll, describe, expect, it } from "vitest";
import { EntityType, EventLogType } from "../../../apps/api/src/config/event-log-types.js";
import { createTestPool } from "../../support/db.js";

// The app enum and the DB CHECK constraint must list the same values:
// a type missing from the DB fails at insert time, in production.
describe("event_log type enum", () => {
  const pool = createTestPool();
  afterAll(async () => {
    await pool.end();
  });

  const allowedBy = async (constraint: string) => {
    const { rows } = await pool.query("SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = $1", [
      constraint,
    ]);
    return [...rows[0].def.matchAll(/'([A-Za-z_]+)'/g)].map((m) => m[1]).sort();
  };

  it("should match the event_log.type CHECK constraint exactly", async () => {
    expect(Object.values(EventLogType).sort()).toEqual(await allowedBy("event_log_type_check"));
  });

  it("should match the event_log.entity_type CHECK constraint exactly", async () => {
    expect(Object.values(EntityType).sort()).toEqual(await allowedBy("event_log_entity_type_check"));
  });
});
