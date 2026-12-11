import express, { type Express } from "express";
import helmet from "helmet";
import type pg from "pg";
import type { Config } from "./config/index.js";
import { healthRouter } from "./platform/health.routes.js";

export interface AppDeps {
  config: Config;
  pool: pg.Pool;
}

export function createApp(_deps: AppDeps): Express {
  const app = express();
  app.use(helmet());
  app.use(express.json());
  app.use(healthRouter);
  return app;
}
