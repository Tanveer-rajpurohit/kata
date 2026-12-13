import { buildApi } from "./bootstrap.js";
import { purgeStaleRows } from "./jobs/maintenance.js";
import { sweepExpiredHolds } from "./jobs/hold-sweeper.js";
import { systemClock } from "./lib/clock.js";
import { logger } from "./lib/logger.js";

const SWEEP_INTERVAL_MS = 30_000;
const SHUTDOWN_GRACE_MS = 10_000;

const { app, config, pool, redis } = buildApi(process.env);
const server = app.listen(config.PORT, () => {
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
