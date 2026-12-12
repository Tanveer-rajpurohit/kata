import type { Pool, PoolClient } from "@repo/db";
import { AppError } from "../lib/errors.js";
import type { NewUser, User } from "../models/user.model.js";


type Db = Pool | PoolClient;

const USER_COLUMNS = `id, name, email, role, token_version AS "tokenVersion", created_at AS "createdAt"`;

export class UserRepository {
  constructor(private readonly db: Db) {}

  async insert(user: NewUser): Promise<User> {
    try {
      const { rows } = await this.db.query<User>(
        `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING ${USER_COLUMNS}`,
        [user.name, user.email, user.passwordHash],
      );
      return rows[0]!;
    } catch (err) {
      if (isUniqueViolation(err, EMAIL_UNIQUE_CONSTRAINT)) {
        throw new AppError(409, "EMAIL_TAKEN", "Email is already registered");
      }
      throw err;
    }
  }

  async findById(id: string): Promise<User | undefined> {
    const { rows } = await this.db.query<User>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id]);
    return rows[0];
  }

  // lower(email) matches the users_email_lower_uq index.
  async findCredentialsByEmail(email: string): Promise<(User & { passwordHash: string }) | undefined> {
    const { rows } = await this.db.query<User & { passwordHash: string }>(
      `SELECT ${USER_COLUMNS}, password_hash AS "passwordHash" FROM users WHERE lower(email) = lower($1)`,
      [email],
    );
    return rows[0];
  }

  /** Sets a new hash and bumps token_version, which voids every access token. */
  async replacePassword(id: string, passwordHash: string): Promise<User> {
    const { rows } = await this.db.query<User>(
      `UPDATE users SET password_hash = $2, token_version = token_version + 1 WHERE id = $1 RETURNING ${USER_COLUMNS}`,
      [id, passwordHash],
    );
    return rows[0]!;
  }
}

const UNIQUE_VIOLATION = "23505";
const EMAIL_UNIQUE_CONSTRAINT = "users_email_lower_uq";

function isUniqueViolation(err: unknown, constraint: string): boolean {
  if (typeof err !== "object" || err === null) return false;
  const { code, constraint: violated } = err as { code?: unknown; constraint?: unknown };
  return code === UNIQUE_VIOLATION && violated === constraint;
}
