import { Redis } from "ioredis";
import nodemailer from "nodemailer";
import { createPool } from "@repo/db";
import { createApp } from "./app.js";
import { S3Storage } from "./lib/storage/s3-storage.js";
import { loadConfig } from "./config/index.js";
import { purgeStaleRows } from "./jobs/maintenance.js";
import { sweepExpiredHolds } from "./jobs/hold-sweeper.js";
import { systemClock } from "./lib/clock.js";
import { logger } from "./lib/logger.js";
import { LogMailer, SmtpMailer } from "./lib/mailer.js";
import { RedisRateLimitStore } from "./lib/rate-limit/redis-store.js";

const SWEEP_INTERVAL_MS = 30_000;
const SHUTDOWN_GRACE_MS = 10_000;

const config = loadConfig(process.env);
const pool = createPool(config.DATABASE_URL);
pool.on("error", (err) => logger.error({ err: err.message }, "idle postgres client error"));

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

// Port 465 is implicit TLS; 587 upgrades with STARTTLS (requireTLS refuses plaintext).
const mailer = config.SMTP_HOST
  ? new SmtpMailer(
      nodemailer.createTransport({
        host: config.SMTP_HOST,
        port: config.SMTP_PORT,
        secure: config.SMTP_PORT === 465,
        requireTLS: config.SMTP_PORT !== 465,
        auth: config.SMTP_USERNAME ? { user: config.SMTP_USERNAME, pass: config.SMTP_PASSWORD } : undefined,
      }),
      config.SMTP_FROM_EMAIL ?? config.SMTP_USERNAME ?? "no-reply@localhost",
    )
  : new LogMailer(config.NODE_ENV !== "production");
if (!config.SMTP_HOST) logger.warn("SMTP_HOST not set: password reset links are only logged (dev)");

const storage =
  config.S3_BUCKET && config.S3_ACCESS_KEY_ID && config.S3_SECRET_ACCESS_KEY
    ? new S3Storage({
        endpoint: config.S3_ENDPOINT,
        region: config.S3_REGION,
        bucket: config.S3_BUCKET,
        credentials: { accessKeyId: config.S3_ACCESS_KEY_ID, secretAccessKey: config.S3_SECRET_ACCESS_KEY },
        publicBaseUrl: config.S3_PUBLIC_URL ?? `${config.S3_ENDPOINT.replace(/\/$/, "")}/${config.S3_BUCKET}`,
        clock: systemClock,
      })
    : undefined;
if (!storage) logger.warn("S3_BUCKET not set: event photo uploads are off");

const server = createApp({
  config,
  pool,
  mailer,
  storage,
  rateLimits: { enabled: config.RATE_LIMITS === "on", store: redis ? new RedisRateLimitStore(redis) : undefined },
  readinessChecks: redis ? { redis: () => redis.ping() } : {},
}).listen(config.PORT, () => {
  logger.info(`api listening on port ${config.PORT}`);
});

// Background safety net for abandoned holds, plus table housekeeping. Every
// instance may run it: the event row lock makes concurrent sweeps harmless.
let isSweeping = false;
const sweepTimer = setInterval(async () => {
  if (isSweeping) return; // a slow run must not overlap the next tick
  isSweeping = true;
  try {
    const now = systemClock.now();
    const expired = await sweepExpiredHolds(pool, now);
    if (expired > 0) logger.info({ expired }, "expired lapsed holds");
    await purgeStaleRows(pool, now);
  } catch (err) {
    logger.error({ err }, "background sweep failed");
  } finally {
    isSweeping = false;
  }
}, SWEEP_INTERVAL_MS);

// Graceful shutdown: stop taking requests, let in-flight ones finish, then
// close Postgres and Redis. A hard deadline stops a stuck request blocking deploys.
let isShuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info({ signal }, "shutting down");
  clearInterval(sweepTimer);
  const deadline = setTimeout(() => {
    logger.error("shutdown deadline passed; exiting");
    process.exit(1);
  }, SHUTDOWN_GRACE_MS);
  deadline.unref();

  await new Promise<void>((resolve) => server.close(() => resolve()));
  await Promise.allSettled([pool.end(), redis?.quit()]);
  logger.info("shutdown complete");
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
