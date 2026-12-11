import type { Pool, PoolClient } from "@repo/db";
import { AppError } from "../../platform/errors.js";

export type Role = "USER" | "ADMIN";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  tokenVersion: number;
  createdAt: Date;
}

export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
}

export class UserRepository {
  constructor(private readonly db: Pool | PoolClient) {}

  async insert(user: NewUser): Promise<User> {
    try {
      const { rows } = await this.db.query<User>(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id, name, email, role, token_version AS "tokenVersion", created_at AS "createdAt"`,
        [user.name, user.email, user.passwordHash],
      );
      return rows[0];
    } catch (err) {
      if (isUniqueViolation(err, EMAIL_UNIQUE_CONSTRAINT)) {
        throw new AppError(409, "EMAIL_TAKEN", "Email is already registered");
      }
      throw err;
    }
  }
}

const UNIQUE_VIOLATION = "23505";
const EMAIL_UNIQUE_CONSTRAINT = "users_email_lower_uq";

function isUniqueViolation(err: unknown, constraint: string): boolean {
  if (typeof err !== "object" || err === null) return false;
  const { code, constraint: violated } = err as { code?: unknown; constraint?: unknown };
  return code === UNIQUE_VIOLATION && violated === constraint;
}
