import type { Clock } from "../clock.js";
import type { HitResult, PeekResult, RateLimitStore } from "./rate-limiter.js";

// clock. Per process only: use Redis when more than one instance runs.
export class MemoryRateLimitStore implements RateLimitStore {
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly clock: Clock) {}

  async hit(key: string, limit: number, windowMs: number): Promise<HitResult> {
    const now = this.clock.now().getTime();
    const live = this.prune(key, now, windowMs);
    if (live.length < limit) {
      live.push(now);
      this.hits.set(key, live);
      return { allowed: true, count: live.length, retryAfterMs: 0 };
    }
    return { allowed: false, count: live.length, retryAfterMs: live[live.length - limit]! + windowMs - now };
  }

  async peek(key: string, limit: number, windowMs: number): Promise<PeekResult> {
    const now = this.clock.now().getTime();
    const live = this.prune(key, now, windowMs);
    const retryAfterMs = live.length >= limit ? live[live.length - limit]! + windowMs - now : 0;
    return { count: live.length, retryAfterMs };
  }

  async reset(key: string): Promise<void> {
    this.hits.delete(key);
  }

  private prune(key: string, now: number, windowMs: number): number[] {
    const live = (this.hits.get(key) ?? []).filter((t) => t > now - windowMs);
    if (live.length === 0) this.hits.delete(key);
    else this.hits.set(key, live);
    return live;
  }
}
