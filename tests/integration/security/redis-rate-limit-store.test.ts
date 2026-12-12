import { GenericContainer, type StartedTestContainer } from "testcontainers";
import { Redis } from "ioredis";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { RedisRateLimitStore } from "../../../apps/api/src/lib/rate-limit/redis-store.js";

// The production store: one Lua script per hit, so check-and-add is atomic
// across every API instance sharing the Redis.
describe("RedisRateLimitStore (real Redis)", () => {
  let container: StartedTestContainer;
  let redis: Redis;
  let store: RedisRateLimitStore;

  beforeAll(async () => {
    container = await new GenericContainer("redis:7-alpine").withExposedPorts(6379).start();
    redis = new Redis({ host: container.getHost(), port: container.getMappedPort(6379) });
    store = new RedisRateLimitStore(redis);
  });
  beforeEach(async () => {
    await redis.flushall();
  });
  afterAll(async () => {
    await redis?.quit();
    await container?.stop();
  });

  it("should allow exactly the limit and then refuse", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push((await store.hit("k", 3, 60_000)).allowed);
    expect(results).toEqual([true, true, true, false]);
  });

  it("should allow exactly 10 of 50 concurrent hits", async () => {
    const results = await Promise.all(Array.from({ length: 50 }, () => store.hit("burst", 10, 60_000)));
    expect(results.filter((r) => r.allowed)).toHaveLength(10);
  });

  it("should report a retry time within the window when refusing", async () => {
    await store.hit("r", 1, 60_000);
    const refused = await store.hit("r", 1, 60_000);
    expect(refused.retryAfterMs).toBeGreaterThan(55_000);
    expect(refused.retryAfterMs).toBeLessThanOrEqual(60_000);
  });

  it("should let hits through again once the window slides past", async () => {
    await store.hit("slide", 1, 300);
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect((await store.hit("slide", 1, 300)).allowed).toBe(true);
  });

  it("should count without consuming on peek", async () => {
    await store.hit("p", 5, 60_000);
    await store.peek("p", 5, 60_000);
    await store.peek("p", 5, 60_000);
    expect((await store.peek("p", 5, 60_000)).count).toBe(1);
  });

  it("should clear a key on reset", async () => {
    await store.hit("x", 1, 60_000);
    await store.reset("x");
    expect((await store.hit("x", 1, 60_000)).allowed).toBe(true);
  });

  it("should set a TTL so idle keys disappear", async () => {
    await store.hit("ttl", 5, 60_000);
    const ttl = await redis.pttl("ttl");
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(60_000);
  });
});
