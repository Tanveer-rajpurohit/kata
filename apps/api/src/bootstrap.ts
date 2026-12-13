import type { Express } from "express";
import { Redis } from "ioredis";
import nodemailer from "nodemailer";
import { createPool, type Pool } from "@repo/db";
import { createApp } from "./app.js";
import { S3Storage } from "./lib/storage/s3-storage.js";
import { type Config, loadConfig } from "./config/index.js";
import { systemClock } from "./lib/clock.js";
import { logger } from "./lib/logger.js";
import { LogMailer, SmtpMailer } from "./lib/mailer.js";
import { RedisRateLimitStore } from "./lib/rate-limit/redis-store.js";

export interface Api {
  app: Express;
  config: Config;
  pool: Pool;
  redis?: Redis;
}

/**
 * Builds the app and its connections from env. Shared by the long-lived
 * server (server.ts) and the serverless entry (api/index.ts).
 * poolMax: serverless instances are many and short-lived, so each keeps few connections.
 */
export function buildApi(
  env: NodeJS.ProcessEnv,
  options: { poolMax?: number } = {},
): Api {
  const config = loadConfig(env);
  const pool = createPool(
    config.DATABASE_URL,
    options.poolMax ? { max: options.poolMax } : {},
  );
  pool.on("error", (err) =>
    logger.error({ err: err.message }, "idle postgres client error"),
  );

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
  if (!redis)
    logger.warn("REDIS_URL not set: rate limits are per process (in memory)");

  // Port 465 is implicit TLS; 587 upgrades with STARTTLS (requireTLS refuses plaintext).
  const mailer = config.SMTP_HOST
    ? new SmtpMailer(
        nodemailer.createTransport({
          host: config.SMTP_HOST,
          port: config.SMTP_PORT,
          secure: config.SMTP_PORT === 465,
          requireTLS: config.SMTP_PORT !== 465,
          auth: config.SMTP_USERNAME
            ? { user: config.SMTP_USERNAME, pass: config.SMTP_PASSWORD }
            : undefined,
        }),
        config.SMTP_FROM_EMAIL ?? config.SMTP_USERNAME ?? "no-reply@localhost",
      )
    : new LogMailer(config.NODE_ENV !== "production");
  if (!config.SMTP_HOST)
    logger.warn(
      "SMTP_HOST not set: password reset links are only logged (dev)",
    );

  const storage =
    config.S3_BUCKET && config.S3_ACCESS_KEY_ID && config.S3_SECRET_ACCESS_KEY
      ? new S3Storage({
          endpoint: config.S3_ENDPOINT,
          region: config.S3_REGION,
          bucket: config.S3_BUCKET,
          credentials: {
            accessKeyId: config.S3_ACCESS_KEY_ID,
            secretAccessKey: config.S3_SECRET_ACCESS_KEY,
          },
          publicBaseUrl:
            config.S3_PUBLIC_URL ??
            `${config.S3_ENDPOINT.replace(/\/$/, "")}/${config.S3_BUCKET}`,
          clock: systemClock,
        })
      : undefined;
  if (!storage) logger.warn("S3_BUCKET not set: event photo uploads are off");

  const app = createApp({
    config,
    pool,
    mailer,
    storage,
    rateLimits: {
      enabled: config.RATE_LIMITS === "on",
      store: redis ? new RedisRateLimitStore(redis) : undefined,
    },
    readinessChecks: redis ? { redis: () => redis.ping() } : {},
  });
  return { app, config, pool, redis };
}
