import { Redis } from "ioredis";
import { createPool } from "@repo/db";
import { createApp } from "./app.js";
import { loadConfig } from "./config/index.js";
import { logger } from "./lib/logger.js";
import { RedisRateLimitStore } from "./lib/rate-limit/redis-store.js";

const config = loadConfig(process.env);
const pool = createPool(config.DATABASE_URL);

// Fail fast instead of queueing commands while Redis is down, and time out a
// stalled connection (it never errors on its own, so requests would hang).
// The limiter then fails open and logs (see RateLimiter.safely).
const REDIS_COMMAND_TIMEOUT_MS = 300;
const redis = config.REDIS_URL
  ? new Redis(config.REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      commandTimeout: REDIS_COMMAND_TIMEOUT_MS,
    })
  : undefined;
redis?.on("error", (err) => logger.warn({ err: err.message }, "redis error"));
if (!redis) logger.warn("REDIS_URL not set: rate limits are per process (in memory)");

createApp({
  config,
  pool,
  rateLimits: { enabled: true, store: redis ? new RedisRateLimitStore(redis) : undefined },
}).listen(config.PORT, () => {
  logger.info(`api listening on port ${config.PORT}`);
});
