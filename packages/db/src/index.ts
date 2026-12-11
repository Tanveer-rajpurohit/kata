import { fileURLToPath } from "node:url";
import { runner } from "node-pg-migrate";
import pg from "pg";

export type Pool = pg.Pool;
export type PoolClient = pg.PoolClient;

const MIGRATIONS_DIR = fileURLToPath(new URL("../migrations", import.meta.url));

export function createPool(
  url: string,
  options: Omit<pg.PoolConfig, "connectionString"> = {},
): Pool {
  return new pg.Pool({ ...options, connectionString: url });
}

export async function migrate(url: string): Promise<void> {
  await runner({
    databaseUrl: url,
    dir: MIGRATIONS_DIR,
    direction: "up",
    migrationsTable: "pgmigrations",
    log: () => {},
  });
}

// Unit of work: every query in fn shares one connection and commits atomically.
export async function withTransaction<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
