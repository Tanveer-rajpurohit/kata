// Shapes the API works with. Columns are snake_case in SQL and mapped in repositories.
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
