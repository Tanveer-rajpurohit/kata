import type { PoolClient } from "@repo/db";

export type ClaimResult =
  | { kind: "claimed" }
  | { kind: "replay"; status: number; body: unknown }
  | { kind: "mismatch" };

export class IdempotencyRepository {
  constructor(private readonly db: PoolClient) {}

  // Runs inside the booking transaction. If another request with the same key
  // is still in flight, this INSERT waits for it on the primary key: when it
  // commits we replay its response, when it rolls back our insert wins.
  async claim(userId: string, key: string, endpoint: string, requestHash: string): Promise<ClaimResult> {
    const inserted = await this.db.query(
      `INSERT INTO idempotency_keys (user_id, key, endpoint, request_hash) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, key) DO NOTHING`,
      [userId, key, endpoint, requestHash],
    );
    if (inserted.rowCount === 1) return { kind: "claimed" };

    const { rows } = await this.db.query<{ endpoint: string; requestHash: string; status: number; body: unknown }>(
      `SELECT endpoint, request_hash AS "requestHash", response_status AS status, response_body AS body
         FROM idempotency_keys WHERE user_id = $1 AND key = $2`,
      [userId, key],
    );
    const row = rows[0]!;
    if (row.endpoint !== endpoint || row.requestHash !== requestHash) return { kind: "mismatch" };
    return { kind: "replay", status: row.status, body: row.body };
  }

  async saveResponse(userId: string, key: string, status: number, body: unknown): Promise<void> {
    await this.db.query(
      "UPDATE idempotency_keys SET response_status = $3, response_body = $4 WHERE user_id = $1 AND key = $2",
      [userId, key, status, JSON.stringify(body)],
    );
  }
}
