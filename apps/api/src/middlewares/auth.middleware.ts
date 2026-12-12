import type { RequestHandler } from "express";
import type { Pool } from "@repo/db";
import { AppError } from "../lib/errors.js";
import type { Role, User } from "../models/user.model.js";
import { UserRepository } from "../repositories/user.repository.js";
import { verifyAccessToken } from "../lib/tokens.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by requireAuth: the user as stored now, not as the token claims. */
      user?: User;
    }
  }
}

const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;
const unauthenticated = () => new AppError(401, "UNAUTHENTICATED", "Authentication required");

// One primary-key read per request buys instant revocation: a bumped
// token_version (password reset, demotion) or deleted user fails here, and the
// role comes from the DB, so a forged role claim is worthless.
export function createAuthGuard(pool: Pool, jwtSecret: string) {
  const users = new UserRepository(pool);

  const requireAuth: RequestHandler = async (req, _res, next) => {
    const match = BEARER.exec(req.headers.authorization ?? "");
    const claims = match ? verifyAccessToken(match[1]!, jwtSecret) : undefined;
    const user = claims ? await users.findById(claims.sub) : undefined;
    if (!claims || !user || user.tokenVersion !== claims.tv) throw unauthenticated();
    req.user = user;
    next();
  };

  const requireRole =
    (role: Role): RequestHandler =>
    (req, _res, next) => {
      if (req.user?.role !== role) throw new AppError(403, "FORBIDDEN", "You do not have access to this resource");
      next();
    };

  return { requireAuth, requireRole };
}
