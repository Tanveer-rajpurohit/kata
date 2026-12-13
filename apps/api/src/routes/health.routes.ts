import { Router } from "express";
import { AppError } from "../lib/errors.js";

/** name -> probe; a probe passes by resolving. */
export type ReadinessChecks = Record<string, () => Promise<unknown>>;

const CHECK_TIMEOUT_MS = 1_000;

export function createHealthRouter(checks: ReadinessChecks): Router {
  const router = Router();

  // Liveness: the process is up. Never touches dependencies, so a DB outage
  // does not get healthy containers restarted in a loop.
  // Also the keep-alive target for the free-tier cron (docs/DEPLOY.md). no-store so
  // no cache in between can answer for a sleeping instance.
  router.get("/health", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json({ status: "ok" });
  });

  // Readiness: safe to send traffic. Driver errors may name hosts or
  // credentials, so only the names of failed checks are returned.
  router.get("/ready", async (_req, res) => {
    const results = await Promise.all(
      Object.entries(checks).map(async ([name, probe]) => ((await passes(probe)) ? undefined : name)),
    );
    const failed = results.filter((name): name is string => name !== undefined);
    if (failed.length === 0) {
      res.status(200).json({ status: "ready" });
      return;
    }
    if (failed.includes("database")) throw new AppError(503, "DB_UNAVAILABLE", "Database unavailable", failed);
    throw new AppError(503, "NOT_READY", "A dependency is unavailable", failed);
  });

  return router;
}

async function passes(probe: () => Promise<unknown>): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      probe(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), CHECK_TIMEOUT_MS);
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
