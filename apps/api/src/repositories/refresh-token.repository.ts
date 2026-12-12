import type { Pool, PoolClient } from "@repo/db";

type Db = Pool | PoolClient;

export interface NewRefreshToken {
  userId: string;
  familyId: string;
  tokenVersion: number;
  tokenHash: string;
  expiresAt: Date;
}

export type ConsumeResult =
  | { kind: "rotated"; userId: string; familyId: string; tokenVersion: number }
  | { kind: "reused"; familyId: string }
  | { kind: "invalid" };

export class RefreshTokenRepository {
  constructor(private readonly db: Db) {}

  async insert(token: NewRefreshToken, now: Date): Promise<void> {
    await this.db.query(
      `INSERT INTO refresh_tokens (user_id, family_id, token_version, token_hash, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [token.userId, token.familyId, token.tokenVersion, token.tokenHash, token.expiresAt, now],
    );
  }

  // Conditional UPDATE is the lock: of two parallel refreshes with one token,
  // exactly one sees revoked_at IS NULL. The loser then finds a revoked row,
  // which is indistinguishable from a replay, so it is treated as one.
  async consume(tokenHash: string, now: Date): Promise<ConsumeResult> {
    const rotated = await this.db.query<{ userId: string; familyId: string; tokenVersion: number }>(
      `UPDATE refresh_tokens SET revoked_at = $2
        WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > $2
        RETURNING user_id AS "userId", family_id AS "familyId", token_version AS "tokenVersion"`,
      [tokenHash, now],
    );
    if (rotated.rows[0]) return { kind: "rotated", ...rotated.rows[0] };

    const existing = await this.db.query<{ familyId: string; revoked: boolean }>(
      `SELECT family_id AS "familyId", revoked_at IS NOT NULL AS revoked FROM refresh_tokens WHERE token_hash = $1`,
      [tokenHash],
    );
    const row = existing.rows[0];
    return row?.revoked ? { kind: "reused", familyId: row.familyId } : { kind: "invalid" };
  }

  async revokeFamily(familyId: string, now: Date): Promise<void> {
    await this.db.query(
      "UPDATE refresh_tokens SET revoked_at = $2 WHERE family_id = $1 AND revoked_at IS NULL",
      [familyId, now],
    );
  }

  async revokeFamilyOf(tokenHash: string, now: Date): Promise<void> {
    await this.db.query(
      `UPDATE refresh_tokens SET revoked_at = $2
        WHERE family_id = (SELECT family_id FROM refresh_tokens WHERE token_hash = $1) AND revoked_at IS NULL`,
      [tokenHash, now],
    );
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    await this.db.query(
      "UPDATE refresh_tokens SET revoked_at = $2 WHERE user_id = $1 AND revoked_at IS NULL",
      [userId, now],
    );
  }
}
