import type { Request, RequestHandler } from "express";
import type { RateLimiter, RateLimitRule } from "../lib/rate-limit/rate-limiter.js";

// req.ip honours the app's "trust proxy" setting, so X-Forwarded-For only
// counts when a known proxy sits in front.
export const clientIp = (req: Request): string => req.ip ?? req.socket.remoteAddress ?? "unknown";

export function limitByIp(limiter: RateLimiter, rule: RateLimitRule): RequestHandler {
  return async (req, _res, next) => {
    await limiter.consume(rule, clientIp(req));
    next();
  };
}

/** For authenticated routes: must run after requireAuth. */
export function limitByUser(limiter: RateLimiter, rule: RateLimitRule): RequestHandler {
  return async (req, _res, next) => {
    await limiter.consume(rule, req.user!.id);
    next();
  };
}
