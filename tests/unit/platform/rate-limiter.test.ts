import { describe, expect, it, vi } from "vitest";
import { MemoryRateLimitStore } from "../../../apps/api/src/lib/rate-limit/memory-store.js";
import { RateLimiter, type RateLimitStore } from "../../../apps/api/src/lib/rate-limit/rate-limiter.js";
import { FakeClock } from "../../support/fake-clock.js";

const rule = { name: "login:email", limit: 2, windowMs: 60_000 };

describe("RateLimiter", () => {
  it("should throw RATE_LIMITED with a whole-second retryAfter once the limit is spent", async () => {
    const limiter = new RateLimiter(new MemoryRateLimitStore(new FakeClock()), { enabled: true });
    await limiter.consume(rule, "a@example.com");
    await limiter.consume(rule, "a@example.com");

    await expect(limiter.consume(rule, "a@example.com")).rejects.toMatchObject({
      status: 429,
      code: "RATE_LIMITED",
      retryAfterSeconds: 60,
    });
  });

  it("should never put the raw subject (an email) into the store key", async () => {
    const store = new MemoryRateLimitStore(new FakeClock());
    const hit = vi.spyOn(store, "hit");
    await new RateLimiter(store, { enabled: true }).consume(rule, "a@example.com");

    expect(hit.mock.calls[0]![0]).toMatch(/^rl:login:email:[0-9a-f]{32}$/);
  });

  it("should fail open and log when the store is down", async () => {
    const broken: RateLimitStore = {
      hit: () => Promise.reject(new Error("ECONNREFUSED")),
      peek: () => Promise.reject(new Error("ECONNREFUSED")),
      reset: () => Promise.reject(new Error("ECONNREFUSED")),
    };
    const onStoreError = vi.fn();
    const limiter = new RateLimiter(broken, { enabled: true, onStoreError });

    await expect(limiter.consume(rule, "x")).resolves.toBeUndefined();
    expect(onStoreError).toHaveBeenCalled();
  });

  it("should do nothing when disabled", async () => {
    const limiter = new RateLimiter(new MemoryRateLimitStore(new FakeClock()), { enabled: false });
    for (let i = 0; i < 5; i++) await limiter.consume(rule, "x");
  });
});

describe("MemoryRateLimitStore", () => {
  it("should free a slot when the oldest hit leaves the window", async () => {
    const clock = new FakeClock();
    const store = new MemoryRateLimitStore(clock);
    await store.hit("k", 1, 60_000);
    clock.advance(60_001);
    expect((await store.hit("k", 1, 60_000)).allowed).toBe(true);
  });
});
