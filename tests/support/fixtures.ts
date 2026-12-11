import type { Pool } from "@repo/db";
import type { Express } from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { TEST_JWT_SECRET } from "./build-test-app.js";
import { DAY } from "./fake-clock.js";

let sequence = 0;
const next = () => ++sequence;

export type TestUser = { id: string; email: string; token: string };

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

// Registers through the real API so the user row is exactly what production writes.
export async function registerUser(app: Express, overrides: { email?: string } = {}): Promise<TestUser> {
  const email = overrides.email ?? `user${next()}@example.com`;
  const res = await request(app)
    .post("/api/auth/register")
    .send({ name: "Test User", email, password: "correct-horse-battery" });
  if (res.status !== 201) {
    throw new Error(`registerUser failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { id: res.body.user.id, email, token: res.body.token };
}

// Admins never come from the API: promote in SQL, then mint a token the way
// the API does (sub, role, tv). Admin routes re-read the role from the DB.
export async function registerAdmin(app: Express, pool: Pool): Promise<TestUser> {
  const user = await registerUser(app);
  await pool.query("UPDATE users SET role = 'ADMIN' WHERE id = $1", [user.id]);
  const token = jwt.sign({ sub: user.id, role: "ADMIN", tv: 0 }, TEST_JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return { ...user, token };
}

export type EventRow = {
  id: string;
  event_code: string;
  seats_available: number;
  capacity: number;
  ticket_price_paise: number;
  starts_at: Date;
};

// Inserts straight into the DB so booking tests don't depend on the admin API
// and can create events in the past (the API refuses those).
export async function insertEvent(
  pool: Pool,
  createdBy: string,
  overrides: Partial<{
    eventCode: string;
    name: string;
    venue: string;
    category: "concert" | "conference" | "sports" | "theatre";
    startsAt: Date;
    pricePaise: number;
    capacity: number;
    seatsAvailable: number;
    maxTicketsPerUser: number;
  }> = {},
): Promise<EventRow> {
  const capacity = overrides.capacity ?? 100;
  const { rows } = await pool.query<EventRow>(
    `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price_paise,
                         capacity, seats_available, max_tickets_per_user, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING id, event_code, seats_available, capacity, ticket_price_paise, starts_at`,
    [
      overrides.eventCode ?? `EVT-${next()}`,
      overrides.name ?? "Test Concert",
      overrides.venue ?? "Test Arena",
      overrides.category ?? "concert",
      overrides.startsAt ?? new Date(Date.now() + 7 * DAY),
      overrides.pricePaise ?? 50_000,
      capacity,
      overrides.seatsAvailable ?? capacity,
      overrides.maxTicketsPerUser ?? 10,
      createdBy,
    ],
  );
  return rows[0]!;
}

export async function seatsOf(pool: Pool, eventId: string): Promise<number> {
  const { rows } = await pool.query("SELECT seats_available FROM events WHERE id = $1", [eventId]);
  return rows[0].seats_available;
}

// The capacity invariant from db-design.json: any drift means seats were lost
// or returned twice.
export async function seatInvariantHolds(pool: Pool, eventId: string): Promise<boolean> {
  const { rows } = await pool.query(
    `SELECT e.capacity - e.seats_available = coalesce(sum(b.tickets) FILTER
              (WHERE b.status IN ('HELD','CONFIRMED')), 0) AS ok
       FROM events e LEFT JOIN bookings b ON b.event_id = e.id
      WHERE e.id = $1 GROUP BY e.id`,
    [eventId],
  );
  return rows[0].ok === true;
}

export async function logTypes(pool: Pool, entityId: string): Promise<string[]> {
  const { rows } = await pool.query(
    "SELECT type FROM event_log WHERE entity_id = $1 ORDER BY id",
    [entityId],
  );
  return rows.map((r: { type: string }) => r.type);
}
