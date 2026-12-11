import type { Pool, PoolClient } from "@repo/db";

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
    const { rows } = await this.db.query<User>(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, role, token_version AS "tokenVersion", created_at AS "createdAt"`,
      [user.name, user.email, user.passwordHash],
    );
    return rows[0];
  }
}
