import type { Pool, PoolClient } from "@repo/db";

type Db = Pool | PoolClient;

export class PasswordResetRepository {
  constructor(private readonly db: Db) {}

  /** Issues a token and voids any earlier unused one: only the newest link works. */
  async replaceForUser(userId: string, tokenHash: string, expiresAt: Date, now: Date): Promise<void> {
    await this.voidAllForUser(userId, now);
    await this.db.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at) VALUES ($1, $2, $3, $4)`,
      [userId, tokenHash, expiresAt, now],
    );
  }

  /** Single use: the conditional UPDATE lets exactly one caller redeem a token. */
  async redeem(tokenHash: string, now: Date): Promise<string | undefined> {
    const { rows } = await this.db.query<{ userId: string }>(
      `UPDATE password_reset_tokens SET used_at = $2
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > $2
        RETURNING user_id AS "userId"`,
      [tokenHash, now],
    );
    return rows[0]?.userId;
  }

  async voidAllForUser(userId: string, now: Date): Promise<void> {
    await this.db.query(
      "UPDATE password_reset_tokens SET used_at = $2 WHERE user_id = $1 AND used_at IS NULL",
      [userId, now],
    );
  }
}
