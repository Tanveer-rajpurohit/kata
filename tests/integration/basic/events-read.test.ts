import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { bearer, insertEvent, registerUser, type TestUser } from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";

const DAY = 86_400_000;
const daysFromNow = (d: number) => new Date(Date.now() + d * DAY);

describe("listing, reading and searching events", () => {
  const { app, pool } = buildTestApp({ pool: createTestPool() });
  let user: TestUser;
  const ids: Record<string, string> = {};

  // One shared catalogue; these tests only read.
  beforeAll(async () => {
    await truncateAll(pool);
    user = await registerUser(app);
    const add = async (key: string, o: Parameters<typeof insertEvent>[2]) => {
      ids[key] = (await insertEvent(pool, user.id, o)).id;
    };
    await add("past", { name: "Old Gig", startsAt: daysFromNow(-1) });
    await add("rock", { name: "Rock Night", venue: "NSCI Dome", category: "concert", startsAt: daysFromNow(3), pricePaise: 150_000 });
    await add("tech", { name: "TechConf", venue: "Jio Centre", category: "conference", startsAt: daysFromNow(10), pricePaise: 500_000 });
    await add("cricket", { name: "Cricket Final", venue: "Wankhede", category: "sports", startsAt: daysFromNow(20), pricePaise: 80_000 });
    await add("play", { name: "Hamlet", venue: "Prithvi Theatre", category: "theatre", startsAt: daysFromNow(5), pricePaise: 60_000 });
    await add("pct", { name: "100% Rock", venue: "Blue Frog", category: "concert", startsAt: daysFromNow(6), pricePaise: 40_000 });
  });
  afterAll(async () => {
    await pool.end();
  });

  const names = (res: request.Response) => res.body.items.map((e: { name: string }) => e.name);

  describe("GET /api/events", () => {
    it("should list only upcoming events, soonest first", async () => {
      const res = await request(app).get("/api/events").set(bearer(user.token));
      expect(res.status).toBe(200);
      expect(names(res)).toEqual(["Rock Night", "Hamlet", "100% Rock", "TechConf", "Cricket Final"]);
    });

    it("should paginate with limit and page", async () => {
      const res = await request(app).get("/api/events?limit=2&page=2").set(bearer(user.token));
      expect({ names: names(res), page: res.body.page, limit: res.body.limit }).toEqual({
        names: ["100% Rock", "TechConf"],
        page: 2,
        limit: 2,
      });
    });

    it("should default the page size to 20", async () => {
      const res = await request(app).get("/api/events").set(bearer(user.token));
      expect(res.body.limit).toBe(20);
    });

    it("should return 400 for a limit above 50", async () => {
      const res = await request(app).get("/api/events?limit=500").set(bearer(user.token));
      expectError(res, 400, "VALIDATION_FAILED");
    });
  });

  // Visitors can look before they sign up: the first page of upcoming events,
  // up to 20, is public. Anything more needs an account.
  describe("GET /api/events without logging in", () => {
    it("should list the upcoming events, soonest first", async () => {
      const res = await request(app).get("/api/events");
      expect({ status: res.status, names: res.body.items.map((e: { name: string }) => e.name) }).toEqual({
        status: 200,
        names: ["Rock Night", "Hamlet", "100% Rock", "TechConf", "Cricket Final"],
      });
    });

    it("should allow a page size of up to 20", async () => {
      const res = await request(app).get("/api/events?limit=20");
      expect({ status: res.status, limit: res.body.limit }).toEqual({ status: 200, limit: 20 });
    });

    it("should return 401 for a page size above 20", async () => {
      expectError(await request(app).get("/api/events?limit=21"), 401, "UNAUTHENTICATED");
    });

    it("should return 401 for any page after the first", async () => {
      expectError(await request(app).get("/api/events?page=2"), 401, "UNAUTHENTICATED");
    });

    it("should keep search and event details behind login", async () => {
      expectError(await request(app).get("/api/events/search?q=rock"), 401, "UNAUTHENTICATED");
      expectError(await request(app).get(`/api/events/${ids.rock}`), 401, "UNAUTHENTICATED");
    });
  });

  describe("GET /api/events/:id", () => {
    it("should return one event", async () => {
      const res = await request(app).get(`/api/events/${ids.rock}`).set(bearer(user.token));
      expect({ status: res.status, name: res.body.event.name }).toEqual({ status: 200, name: "Rock Night" });
    });

    it("should return 404 EVENT_NOT_FOUND for an unknown id", async () => {
      const res = await request(app).get("/api/events/00000000-0000-4000-8000-000000000000").set(bearer(user.token));
      expectError(res, 404, "EVENT_NOT_FOUND");
    });

    it("should return 400 for an id that is not a UUID", async () => {
      const res = await request(app).get("/api/events/not-a-uuid").set(bearer(user.token));
      expectError(res, 400, "VALIDATION_FAILED");
    });
  });

  describe("GET /api/events/search", () => {
    const search = (qs: string) => request(app).get(`/api/events/search?${qs}`).set(bearer(user.token));

    it("should match the name partially and case-insensitively", async () => {
      expect(names(await search("q=rOcK"))).toEqual(["Rock Night", "100% Rock"]);
    });

    it("should filter by venue", async () => {
      expect(names(await search("venue=wankhede"))).toEqual(["Cricket Final"]);
    });

    it("should filter by category", async () => {
      expect(names(await search("category=theatre"))).toEqual(["Hamlet"]);
    });

    it("should filter by date range", async () => {
      const from = daysFromNow(4).toISOString();
      const to = daysFromNow(11).toISOString();
      expect(names(await search(`from=${from}&to=${to}`))).toEqual(["Hamlet", "100% Rock", "TechConf"]);
    });

    it("should filter by price range in paise", async () => {
      expect(names(await search("minPrice=50000&maxPrice=150000"))).toEqual(["Rock Night", "Hamlet", "Cricket Final"]);
    });

    it("should combine filters with AND", async () => {
      expect(names(await search("q=rock&maxPrice=100000"))).toEqual(["100% Rock"]);
    });

    it("should exclude past events unless a date range is given", async () => {
      expect(names(await search("q=old"))).toEqual([]);
      const from = daysFromNow(-2).toISOString();
      expect(names(await search(`q=old&from=${from}`))).toEqual(["Old Gig"]);
    });

    it("should return 400 when from is after to", async () => {
      expectError(await search("from=2030-02-01&to=2030-01-01"), 400, "VALIDATION_FAILED");
    });

    it("should return 400 for an unknown category", async () => {
      expectError(await search("category=opera"), 400, "VALIDATION_FAILED");
    });
  });
});
