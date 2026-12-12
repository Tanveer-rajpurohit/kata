import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import { type Pool, type PoolClient, withTransaction } from "@repo/db";
import type { Clock } from "../lib/clock.js";
import { AppError } from "../lib/errors.js";
import { appendEvent } from "../repositories/event-log.repository.js";
import { logger } from "../lib/logger.js";
import type { Mailer } from "../lib/mailer.js";
import type { RateLimiter } from "../lib/rate-limit/rate-limiter.js";
import { EntityType, EventLogType } from "../config/event-log-types.js";
import { AUTH_LIMITS } from "../config/rate-limits.js";
import type { User } from "../models/user.model.js";
import { UserRepository } from "../repositories/user.repository.js";
import type { LoginInput, RegisterInput } from "../validators/auth.validator.js";
import { PasswordResetRepository } from "../repositories/password-reset.repository.js";
import { RefreshTokenRepository } from "../repositories/refresh-token.repository.js";
import {
  hashToken,
  newOpaqueToken,
  REFRESH_TOKEN_TTL_MS,
  RESET_TOKEN_TTL_MS,
  signAccessToken,
} from "../lib/tokens.js";

// docs/db-design.json: bcrypt cost 12 (~250 ms per hash).
const BCRYPT_COST = 12;

export interface Session {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface AuthServiceDeps {
  pool: Pool;
  jwtSecret: string;
  clock: Clock;
  mailer: Mailer;
  limiter: RateLimiter;
  appUrl: string;
}

const invalidCredentials = () => new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
const unauthenticated = () => new AppError(401, "UNAUTHENTICATED", "Session expired. Please log in again.");

export class AuthService {
  // Compared against when the email is unknown, so both paths cost one bcrypt
  // and response time does not reveal which accounts exist.
  private dummyHash?: Promise<string>;

  constructor(private readonly deps: AuthServiceDeps) {}

  async register(input: RegisterInput, ip: string): Promise<Session> {
    const { limiter } = this.deps;
    await limiter.ensureUnder(AUTH_LIMITS.accountsCreatedPerIp, ip);

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
    const session = await withTransaction(this.deps.pool, async (client) => {
      const user = await new UserRepository(client).insert({ ...input, passwordHash });
      await appendEvent(client, {
        type: EventLogType.USER_REGISTERED,
        entityType: EntityType.USER,
        entityId: user.id,
        actorUserId: user.id,
      });
      return this.startSession(client, user, randomUUID());
    });

    await limiter.record(AUTH_LIMITS.accountsCreatedPerIp, ip);
    return session;
  }

  async login(input: LoginInput, ip: string): Promise<Session> {
    const { limiter } = this.deps;
    const accountIp = `${input.email}|${ip}`;
    await limiter.ensureUnder(AUTH_LIMITS.loginFailuresPerAccountIp, accountIp);
    await limiter.ensureUnder(AUTH_LIMITS.loginFailuresPerAccount, input.email);

    const found = await new UserRepository(this.deps.pool).findCredentialsByEmail(input.email);
    const isMatch = await bcrypt.compare(input.password, found?.passwordHash ?? (await this.getDummyHash()));
    if (!found || !isMatch) {
      await limiter.record(AUTH_LIMITS.loginFailuresPerAccountIp, accountIp);
      await limiter.record(AUTH_LIMITS.loginFailuresPerAccount, input.email);
      throw invalidCredentials();
    }

    await limiter.reset(AUTH_LIMITS.loginFailuresPerAccountIp, accountIp);
    const { passwordHash: _omit, ...user } = found;
    return withTransaction(this.deps.pool, (client) => this.startSession(client, user, randomUUID()));
  }

  // Rotation: every refresh token works once. A second use of a rotated token
  // means it leaked, so the whole login (family) is revoked.
  async refresh(rawToken: string | undefined): Promise<Session> {
    if (!rawToken) throw unauthenticated();
    const now = this.deps.clock.now();

    const outcome = await withTransaction(this.deps.pool, async (client) => {
      const tokens = new RefreshTokenRepository(client);
      const consumed = await tokens.consume(hashToken(rawToken), now);
      if (consumed.kind === "reused") {
        await tokens.revokeFamily(consumed.familyId, now);
        return { ok: false as const, reason: "reused" };
      }
      if (consumed.kind === "invalid") return { ok: false as const, reason: "invalid" };

      const user = await new UserRepository(client).findById(consumed.userId);
      if (!user || user.tokenVersion !== consumed.tokenVersion) {
        await tokens.revokeFamily(consumed.familyId, now);
        return { ok: false as const, reason: "stale" };
      }
      return { ok: true as const, session: await this.startSession(client, user, consumed.familyId) };
    });

    if (!outcome.ok) {
      if (outcome.reason === "reused") logger.warn("refresh token reuse detected; session revoked");
      throw unauthenticated();
    }
    return outcome.session;
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await new RefreshTokenRepository(this.deps.pool).revokeFamilyOf(hashToken(rawToken), this.deps.clock.now());
  }

  // Same response whether or not the account exists; only the mail differs.
  async forgotPassword(email: string): Promise<void> {
    await this.deps.limiter.consume(AUTH_LIMITS.forgotPerEmail, email);
    const user = await new UserRepository(this.deps.pool).findCredentialsByEmail(email);
    if (!user) return;

    const now = this.deps.clock.now();
    const token = newOpaqueToken();
    await new PasswordResetRepository(this.deps.pool).replaceForUser(
      user.id,
      hashToken(token),
      new Date(now.getTime() + RESET_TOKEN_TTL_MS),
      now,
    );
    const resetUrl = new URL("/reset-password", this.deps.appUrl);
    resetUrl.searchParams.set("token", token);
    try {
      await this.deps.mailer.sendPasswordReset(user.email, resetUrl.toString());
    } catch (err) {
      // Still 202: a mail outage must not become an account-exists oracle.
      logger.error({ err }, "password reset mail failed");
    }
  }

  async resetPassword(rawToken: string, newPassword: string): Promise<void> {
    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
    const now = this.deps.clock.now();

    const email = await withTransaction(this.deps.pool, async (client) => {
      const resets = new PasswordResetRepository(client);
      const userId = await resets.redeem(hashToken(rawToken), now);
      if (!userId) return undefined;

      const user = await new UserRepository(client).replacePassword(userId, passwordHash);
      await resets.voidAllForUser(userId, now);
      await new RefreshTokenRepository(client).revokeAllForUser(userId, now);
      await appendEvent(client, { type: EventLogType.PASSWORD_RESET, entityType: EntityType.USER, entityId: userId, actorUserId: userId });
      return user.email;
    });

    if (!email) throw new AppError(400, "INVALID_RESET_TOKEN", "This reset link is invalid or has expired");
    // The owner proved control of the inbox: lift any login lockout.
    await this.deps.limiter.reset(AUTH_LIMITS.loginFailuresPerAccount, email);
  }

  private async startSession(client: PoolClient, user: User, familyId: string): Promise<Session> {
    const now = this.deps.clock.now();
    const refreshToken = newOpaqueToken();
    await new RefreshTokenRepository(client).insert(
      {
        userId: user.id,
        familyId,
        tokenVersion: user.tokenVersion,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
      },
      now,
    );
    return { user, accessToken: signAccessToken(user, this.deps.jwtSecret), refreshToken };
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= bcrypt.hash("timing-equaliser-not-a-password", BCRYPT_COST);
    return this.dummyHash;
  }
}
