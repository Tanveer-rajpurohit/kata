import { describe, expect, it } from "vitest";
import { loadConfig } from "../../apps/api/src/config/index.js";

const validEnv = {
  DATABASE_URL: "postgres://user:pass@localhost:5432/tickets",
  JWT_SECRET: "x".repeat(32),
};

describe("loadConfig", () => {
  it.each([
    ["missing", undefined],
    ["31 bytes long", "x".repeat(31)],
  ])("should refuse to start when JWT_SECRET is %s", (_label, jwtSecret) => {
    expect(() => loadConfig({ ...validEnv, JWT_SECRET: jwtSecret })).toThrow(/JWT_SECRET/);
  });
});
