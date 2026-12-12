import { randomBytes } from "node:crypto";
import type { Redis } from "ioredis";
import type { HitResult, PeekResult, RateLimitStore } from "./rate-limiter.js";

// Time comes from Redis (TIME), not from each API instance, so clock skew
// between instances cannot widen or shrink a window. Every hit gets a random
// member: two hits in the same millisecond must count twice.
const HIT_SCRIPT = `
local key = KEYS[1]
local window = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local member = ARGV[3]
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local count = redis.call('ZCARD', key)
if count < limit then
  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, window)
  return {1, count + 1, 0}
end
local edge = redis.call('ZRANGE', key, count - limit, count - limit, 'WITHSCORES')
return {0, count, tonumber(edge[2]) + window - now}
`;

const PEEK_SCRIPT = `
local key = KEYS[1]
local window = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local count = redis.call('ZCARD', key)
if count < limit then
  return {count, 0}
end
local edge = redis.call('ZRANGE', key, count - limit, count - limit, 'WITHSCORES')
return {count, tonumber(edge[2]) + window - now}
`;

export class RedisRateLimitStore implements RateLimitStore {
  constructor(private readonly redis: Redis) {}

  async hit(key: string, limit: number, windowMs: number): Promise<HitResult> {
    const member = randomBytes(8).toString("hex");
    const [allowed, count, retryAfterMs] = (await this.redis.eval(
      HIT_SCRIPT, 1, key, windowMs, limit, member,
    )) as [number, number, number];
    return { allowed: allowed === 1, count, retryAfterMs };
  }

  async peek(key: string, limit: number, windowMs: number): Promise<PeekResult> {
    const [count, retryAfterMs] = (await this.redis.eval(PEEK_SCRIPT, 1, key, windowMs, limit)) as [number, number];
    return { count, retryAfterMs };
  }

  async reset(key: string): Promise<void> {
    await this.redis.del(key);
  }
}
