import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import { runner } from "node-pg-migrate";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

const MIGRATIONS_DIR = fileURLToPath(
  new URL("../../apps/api/src/db/migrations", import.meta.url),
);

let container: StartedPostgreSqlContainer | undefined;

// One Postgres container per test run; every integration file shares it.
export async function setup(project: TestProject) {
  container = await new PostgreSqlContainer("postgres:16-alpine").start();
  const databaseUrl = container.getConnectionUri();

  // Migrations arrive in later cycles; skip until the directory exists.
  if (existsSync(MIGRATIONS_DIR)) {
    await runner({
      databaseUrl,
      dir: MIGRATIONS_DIR,
      direction: "up",
      migrationsTable: "pgmigrations",
      log: () => {},
    });
  }

  project.provide("databaseUrl", databaseUrl);
}

export async function teardown() {
  await container?.stop();
}
