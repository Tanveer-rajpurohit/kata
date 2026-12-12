import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import type { Role } from "../models/user.model.js";

const MINUTE_MS = 60_000;
export const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * MINUTE_MS;
export const RESET_TOKEN_TTL_MS = 15 * MINUTE_MS;
const ALGORITHM = "HS256";

export interface AccessClaims {
  sub: string;
  tv: number;
}

export function signAccessToken(
  user: { id: string; role: Role; tokenVersion: number },
  secret: string,
): string {
  return jwt.sign({ role: user.role, tv: user.tokenVersion }, secret, {
    algorithm: ALGORITHM,
    subject: user.id,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
}

// Pinning the algorithm rejects alg=none and RS/HS confusion.
export function verifyAccessToken(token: string, secret: string): AccessClaims | undefined {
  try {
    const claims = jwt.verify(token, secret, { algorithms: [ALGORITHM] });
    if (typeof claims !== "object" || typeof claims.sub !== "string" || typeof claims.tv !== "number") {
      return undefined;
    }
    return { sub: claims.sub, tv: claims.tv };
  } catch {
    return undefined;
  }
}

/** 256 bits of randomness, URL safe (43 chars). */
export const newOpaqueToken = (): string => randomBytes(32).toString("base64url");

/** Only this digest is stored, so a DB leak does not leak live tokens. */
export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");
