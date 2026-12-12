import { createPool } from "@repo/db";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inject } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { FakeClock, MINUTE } from "../../support/fake-clock.js";
import { bearer, insertEvent } from "../../support/fixtures.js";
import { CapturingMailer } from "../../support/mailer.js";
import { sweepExpiredHolds } from "../../../apps/api/src/jobs/hold-sweeper.js";
import { purgeStaleRows } from "../../../apps/api/src/jobs/maintenance.js";

// Production connects as app_user (grants + RLS from migrations 008/009), not
// as the owner the other tests use. Walk every write path as app_user so a
// missing GRANT fails here, not in production.
describe("full API flow as the least-privileged app_user role", () => {
  const admin = createTestPool();
  let appPool: ReturnType<typeof createPool>;
  const clock = new FakeClock(new Date());
  const mailer = new CapturingMailer();

  beforeAll(async () => {
    await truncateAll(admin);
    await admin.query("ALTER ROLE app_user LOGIN PASSWORD 'app-user-test-only'");
    const url = new URL(inject("databaseUrl"));
    url.username = "app_user";
    url.password = "app-user-test-only";
    appPool = createPool(url.toString());
  });
  afterAll(async () => {
    await appPool?.end();
    await admin.query("ALTER ROLE app_user NOLOGIN PASSWORD NULL");
    await admin.end();
  });

  it("should register, log in, refresh, reset, book, hold, confirm, release, cancel, sweep and purge", async () => {
    const { app } = buildTestApp({ pool: appPool, clock, mailer });
    const password = "correct-horse-battery";
    const statuses: Record<string, number> = {};
    const step = async (name: string, res: Promise<request.Response> | request.Test) => {
      const r = await res;
      statuses[name] = r.status;
      return r;
    };

    const reg = await step("register", request(app).post("/api/auth/register").send({ name: "A", email: "a@example.com", password }));
    const login = await step("login", request(app).post("/api/auth/login").send({ email: "a@example.com", password }));
    const cookie = (login.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith("refresh_token="))!.split(";")[0]!;
    await step("refresh", request(app).post("/api/auth/refresh").set("Cookie", cookie));
    await step("forgot", request(app).post("/api/auth/forgot-password").send({ email: "a@example.com" }));
    await step("reset", request(app).post("/api/auth/reset-password").send({ token: mailer.lastTokenFor("a@example.com"), password }));
    const token = (await request(app).post("/api/auth/login").send({ email: "a@example.com", password })).body.token;

    await admin.query("UPDATE users SET role = 'ADMIN' WHERE id = $1", [reg.body.user.id]);
    const created = await step(
      "create event",
      request(app).post("/api/events").set(bearer(token)).send({
        eventCode: "LP-1", name: "Least Privilege", venue: "V", category: "concert",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(), ticketPricePaise: 100, capacity: 50,
      }),
    );
    const eventId = created.body.event.id;
    await step("update event", request(app).put(`/api/events/${eventId}`).set(bearer(token)).send({ name: "LP", version: 1 }));
    await step("add seats", request(app).post(`/api/events/${eventId}/add-seats`).set(bearer(token)).send({ seats: 5 }));
    await step("search", request(app).get("/api/events/search?q=LP").set(bearer(token)));

    const booked = await step(
      "book (idempotent)",
      request(app).post(`/api/events/${eventId}/book`).set(bearer(token)).set("Idempotency-Key", "lp-key-0001").send({ tickets: 1 }),
    );
    await step("cancel", request(app).post(`/api/bookings/${booked.body.booking.id}/cancel`).set(bearer(token)));
    const held = await step("hold", request(app).post(`/api/events/${eventId}/hold`).set(bearer(token)).send({ tickets: 1 }));
    await step("confirm", request(app).post(`/api/bookings/${held.body.booking.id}/confirm`).set(bearer(token)));
    const held2 = await step("hold again", request(app).post(`/api/events/${eventId}/hold`).set(bearer(token)).send({ tickets: 1 }));
    await step("release", request(app).post(`/api/bookings/${held2.body.booking.id}/release`).set(bearer(token)));
    await step("my bookings", request(app).get("/api/bookings/me").set(bearer(token)));
    await step("hold to expire", request(app).post(`/api/events/${eventId}/hold`).set(bearer(token)).send({ tickets: 1 }));
    await step("logout", request(app).post("/api/auth/logout").set("Cookie", cookie));

    clock.advance(5 * MINUTE);
    const swept = await sweepExpiredHolds(appPool, clock.now());
    clock.advance(48 * 60 * MINUTE);
    await purgeStaleRows(appPool, clock.now());
    const other = await insertEvent(admin, reg.body.user.id);
    await step("delete event", request(app).delete(`/api/events/${other.id}`).set(bearer(token)));

    expect({ statuses, swept }).toEqual({
      statuses: {
        register: 201, login: 200, refresh: 200, forgot: 202, reset: 200,
        "create event": 201, "update event": 200, "add seats": 200, search: 200,
        "book (idempotent)": 201, cancel: 200, hold: 201, confirm: 200, "hold again": 201, release: 200,
        "my bookings": 200, "hold to expire": 201, logout: 204, "delete event": 204,
      },
      swept: 1,
    });
  });
});
