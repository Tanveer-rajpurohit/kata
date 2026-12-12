import { Router } from "express";
import type { Pool } from "@repo/db";
import { AppError } from "../lib/errors.js";

export function createHealthRouter(pool: Pool): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  router.get("/ready", async (_req, res, next) => {
    try {
      await pool.query("SELECT 1");
    } catch {
      // Driver error text may reveal hosts or credentials; never forward it.
      next(new AppError(503, "DB_UNAVAILABLE", "Database unavailable"));
      return;
    }
    res.status(200).json({ status: "ready" });
  });

  return router;
}
