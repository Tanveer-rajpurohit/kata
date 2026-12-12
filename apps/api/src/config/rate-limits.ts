import type { RateLimitRule } from "../lib/rate-limit/rate-limiter.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

// Layered on purpose: IP limits stop one machine hammering, per-account limits
// stop a botnet spraying one victim, and per account+IP keeps an attacker from
// locking the real user out everywhere.
export const AUTH_LIMITS = {
  registerAttemptsPerIp: { name: "register:ip", limit: 20, windowMs: HOUR },
  accountsCreatedPerIp: { name: "register:created:ip", limit: 5, windowMs: HOUR },
  loginAttemptsPerIp: { name: "login:ip", limit: 5, windowMs: MINUTE },
  loginFailuresPerAccountIp: { name: "login:fail:email-ip", limit: 5, windowMs: 15 * MINUTE },
  loginFailuresPerAccount: { name: "login:fail:email", limit: 20, windowMs: 15 * MINUTE },
  refreshPerIp: { name: "refresh:ip", limit: 30, windowMs: MINUTE },
  forgotPerIp: { name: "forgot:ip", limit: 10, windowMs: HOUR },
  forgotPerEmail: { name: "forgot:email", limit: 3, windowMs: HOUR },
  resetPerIp: { name: "reset:ip", limit: 10, windowMs: 15 * MINUTE },
} satisfies Record<string, RateLimitRule>;

// Per user, not per IP: a logged-in scalper behind many IPs is still one user.
export const BOOKING_LIMITS = {
  bookPerUser: { name: "book:user", limit: 20, windowMs: MINUTE },
} satisfies Record<string, RateLimitRule>;
