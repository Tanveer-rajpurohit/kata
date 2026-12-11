import { Router } from "express";
import type { Pool } from "@repo/db";
import { createIdentityController } from "./identity.controller.js";
import { UserRepository } from "./identity.repository.js";
import { IdentityService } from "./identity.service.js";

export function createIdentityRouter(pool: Pool, jwtSecret: string): Router {
  const controller = createIdentityController(
    new IdentityService(new UserRepository(pool), jwtSecret),
  );
  const router = Router();
  router.post("/api/auth/register", controller.register);
  return router;
}
