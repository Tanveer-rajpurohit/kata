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

// E2E suites register dozens of accounts from one IP; they switch limits off.
// Production must never be able to.
describe("RATE_LIMITS", () => {
  it("should default to on", () => {
    expect(loadConfig(validEnv).RATE_LIMITS).toBe("on");
  });

  it("should allow off outside production", () => {
    expect(loadConfig({ ...validEnv, NODE_ENV: "development", RATE_LIMITS: "off" }).RATE_LIMITS).toBe("off");
  });

  it("should refuse to start with limits off in production", () => {
    expect(() => loadConfig({ ...validEnv, NODE_ENV: "production", RATE_LIMITS: "off" })).toThrow(/RATE_LIMITS/);
  });
});
