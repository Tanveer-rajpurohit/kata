import { createHash } from "node:crypto";
import { RateLimitedError } from "../errors.js";

export interface RateLimitRule {
  /** Key namespace, e.g. "login:ip". */
  name: string;
  limit: number;
  windowMs: number;
}

export interface HitResult {
  allowed: boolean;
  count: number;
  retryAfterMs: number;
}

export interface PeekResult {
  count: number;
  /** Time until count drops below `limit`; 0 when already below. */
  retryAfterMs: number;
}

// Sliding-window log. Two implementations: Redis (shared across instances,
// production) and memory (tests, single-instance dev).
export interface RateLimitStore {
  /** Atomically: drop expired entries, add one if under limit. */
  hit(key: string, limit: number, windowMs: number): Promise<HitResult>;
  /** Count without adding. */
  peek(key: string, limit: number, windowMs: number): Promise<PeekResult>;
  reset(key: string): Promise<void>;
}

const UNCAPPED = Number.MAX_SAFE_INTEGER;

export class RateLimiter {
  constructor(
    private readonly store: RateLimitStore,
    private readonly options: { enabled: boolean; onStoreError?: (err: unknown) => void },
  ) {}

  /** Count this request; throw 429 when the rule is already spent. */
  async consume(rule: RateLimitRule, subject: string): Promise<void> {
    const result = await this.safely(() => this.store.hit(this.key(rule, subject), rule.limit, rule.windowMs));
    if (result && !result.allowed) throw new RateLimitedError(toSeconds(result.retryAfterMs));
  }

  /** Throw 429 if the rule is spent, without counting (lockout checks). */
  async ensureUnder(rule: RateLimitRule, subject: string): Promise<void> {
    const result = await this.safely(() => this.store.peek(this.key(rule, subject), rule.limit, rule.windowMs));
    if (result && result.count >= rule.limit) throw new RateLimitedError(toSeconds(result.retryAfterMs));
  }

  /** Count an outcome (a failed login, a created account) without enforcing. */
  async record(rule: RateLimitRule, subject: string): Promise<void> {
    await this.safely(() => this.store.hit(this.key(rule, subject), UNCAPPED, rule.windowMs));
  }

  async reset(rule: RateLimitRule, subject: string): Promise<void> {
    await this.safely(() => this.store.reset(this.key(rule, subject)));
  }

  // Subjects are emails and IPs: hash them so Redis never holds PII in keys.
  private key(rule: RateLimitRule, subject: string): string {
    const digest = createHash("sha256").update(subject).digest("hex").slice(0, 32);
    return `rl:${rule.name}:${digest}`;
  }

  // Fail open: a Redis outage must not take login down for everyone. The
  // trade-off is no brute-force throttling while Redis is down, so it is logged.
  private async safely<T>(op: () => Promise<T>): Promise<T | undefined> {
    if (!this.options.enabled) return undefined;
    try {
      return await op();
    } catch (err) {
      this.options.onStoreError?.(err);
      return undefined;
    }
  }
}

function toSeconds(ms: number): number {
  return Math.max(1, Math.ceil(ms / 1000));
}
