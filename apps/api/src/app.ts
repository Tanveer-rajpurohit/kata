import express, { type Express } from "express";
import helmet from "helmet";
import type { Pool } from "@repo/db";
import type { Config } from "./config/index.js";
import { createAuthGuard } from "./middlewares/auth.middleware.js";
import { createBookingRouter } from "./routes/booking.routes.js";
import { BookingService } from "./services/booking.service.js";
import { createTicketRouter } from "./routes/ticket.routes.js";
import { TicketService } from "./services/ticket.service.js";
import { createEventRouter } from "./routes/event.routes.js";
import { EventService } from "./services/event.service.js";
import { createAuthRouter } from "./routes/auth.routes.js";
import { AuthService } from "./services/auth.service.js";
import { type Clock, systemClock } from "./lib/clock.js";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware.js";
import { createMaintenanceRouter } from "./routes/maintenance.routes.js";
import { createHealthRouter, type ReadinessChecks } from "./routes/health.routes.js";
import { requestId } from "./middlewares/request-id.middleware.js";
import { logger } from "./lib/logger.js";
import { LogMailer, type Mailer } from "./lib/mailer.js";
import type { ObjectStorage } from "./lib/storage/object-storage.js";
import { MemoryRateLimitStore } from "./lib/rate-limit/memory-store.js";
import { RateLimiter, type RateLimitStore } from "./lib/rate-limit/rate-limiter.js";

const MAX_BODY = "10kb";

export interface AppDeps {
  config: Config;
  pool: Pool;
  clock?: Clock;
  mailer?: Mailer;
  /** store defaults to in-memory; server.ts passes the Redis store. */
  rateLimits?: { enabled: boolean; store?: RateLimitStore };
  /** Extra /ready probes (server.ts adds Redis). The database probe is always on. */
  readinessChecks?: ReadinessChecks;
  /** Event photos. Unset: uploads answer 503 STORAGE_UNAVAILABLE, everything else works. */
  storage?: ObjectStorage;
}

export function createApp(deps: AppDeps): Express {
  const { config, pool } = deps;
  const clock = deps.clock ?? systemClock;
  const isProduction = config.NODE_ENV === "production";
  const limiter = new RateLimiter(deps.rateLimits?.store ?? new MemoryRateLimitStore(clock), {
    enabled: deps.rateLimits?.enabled ?? true,
    onStoreError: (err) => logger.error({ err }, "rate limit store unavailable; failing open"),
  });
  const { requireAuth, requireRole } = createAuthGuard(pool, config.JWT_SECRET);
  const identity = new AuthService({
    pool,
    jwtSecret: config.JWT_SECRET,
    clock,
    mailer: deps.mailer ?? new LogMailer(!isProduction),
    limiter,
    appUrl: config.APP_URL,
  });

  const app = express();
  app.set("trust proxy", config.TRUST_PROXY_HOPS);
  app.use(requestId);
  app.use(helmet());
  app.use(express.json({ limit: MAX_BODY }));
  app.use(createHealthRouter({ database: () => pool.query("SELECT 1"), ...deps.readinessChecks }));
  app.use(
    createAuthRouter({ service: identity, limiter, requireAuth, appUrl: config.APP_URL, secureCookies: isProduction }),
  );
  app.use(
    createEventRouter({ service: new EventService({ pool, clock, storage: deps.storage }), requireAuth, requireAdmin: requireRole("ADMIN") }),
  );
  app.use(createBookingRouter({ service: new BookingService({ pool, clock }), limiter, requireAuth }));
  app.use(
    createTicketRouter({
      service: new TicketService({ pool, clock, secret: config.JWT_SECRET }),
      requireAuth,
      requireAdmin: requireRole("ADMIN"),
    }),
  );
  if (config.CRON_SECRET) app.use(createMaintenanceRouter({ pool, clock, cronSecret: config.CRON_SECRET }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
