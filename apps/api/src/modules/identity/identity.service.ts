import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import type { User, UserRepository } from "./identity.repository.js";

// docs/db-design.json: bcrypt cost 12 (~250 ms per hash).
const BCRYPT_COST = 12;
const TOKEN_TTL = "1h";

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export class IdentityService {
  constructor(
    private readonly users: UserRepository,
    private readonly jwtSecret: string,
  ) {}

  async register(input: RegisterInput): Promise<{ user: User; token: string }> {
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
    const user = await this.users.insert({ name: input.name, email: input.email, passwordHash });
    return { user, token: this.signToken(user) };
  }

  private signToken(user: User): string {
    return jwt.sign({ role: user.role, tv: user.tokenVersion }, this.jwtSecret, {
      algorithm: "HS256",
      subject: String(user.id),
      expiresIn: TOKEN_TTL,
    });
  }
}
