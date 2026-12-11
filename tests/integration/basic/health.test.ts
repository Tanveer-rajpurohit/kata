import pg from "pg";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../../apps/api/src/app.js";
import { loadConfig } from "../../../apps/api/src/config/index.js";

const UNREACHABLE_DATABASE_URL = "postgres://nobody:x@127.0.0.1:1/none";

describe("GET /health", () => {
  const config = loadConfig({
    DATABASE_URL: UNREACHABLE_DATABASE_URL,
    JWT_SECRET: "x".repeat(32),
  });
  const pool = new pg.Pool({ connectionString: UNREACHABLE_DATABASE_URL });
  const app = createApp({ config, pool });

  afterAll(async () => {
    await pool.end();
  });

  it("should return 200 with status ok", async () => {
    const response = await request(app).get("/health");

    expect({ status: response.status, body: response.body }).toEqual({
      status: 200,
      body: { status: "ok" },
    });
  });
});
