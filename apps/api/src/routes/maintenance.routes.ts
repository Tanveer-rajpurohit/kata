import { createHash, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import type { Pool } from "@repo/db";
import { purgeStaleRows } from "../jobs/maintenance.js";
import { sweepExpiredHolds } from "../jobs/hold-sweeper.js";
import type { Clock } from "../lib/clock.js";
import { AppError } from "../lib/errors.js";

/** Hashing first gives equal-length buffers, so the compare is constant time for any input. */
function isSecretMatch(given: string, expected: string): boolean {
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

/**
 * The background sweep as a route, for hosts without a long-lived process
 * (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`). Not mounted without a secret.
 */
export function createMaintenanceRouter(deps: { pool: Pool; clock: Clock; cronSecret: string }): Router {
  const router = Router();
  router.get("/api/internal/maintenance", async (req, res) => {
    if (!isSecretMatch(req.get("authorization") ?? "", `Bearer ${deps.cronSecret}`)) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication required");
    }
    const now = deps.clock.now();
    const expiredHolds = await sweepExpiredHolds(deps.pool, now);
    await purgeStaleRows(deps.pool, now);
    res.set("Cache-Control", "no-store");
    res.json({ expiredHolds });
  });
  return router;
}
