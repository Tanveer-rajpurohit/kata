import express, { type Express } from "express";
import helmet from "helmet";
import type { Pool } from "@repo/db";
import type { Config } from "./config/index.js";
import { createIdentityRouter } from "./modules/identity/identity.routes.js";
import { createHealthRouter } from "./platform/health.routes.js";
import { errorHandler, notFoundHandler } from "./platform/errors.js";

export interface AppDeps {
  config: Config;
  pool: Pool;
}

export function createApp(deps: AppDeps): Express {
  const app = express();
  app.use(helmet());
  app.use(express.json());
  app.use(createHealthRouter(deps.pool));
  app.use(createIdentityRouter(deps.pool, deps.config.JWT_SECRET));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
