# Spec: Event Ticket Booking System (Incubyte TDD Kata)

Design reference: [ARCHITECTURE.md](./ARCHITECTURE.md). Feature notes: [FEATURES-AND-SYSTEM-DESIGN.md](./FEATURES-AND-SYSTEM-DESIGN.md).
Deadline: 2026-12-13, 22:00 IST.

Every acceptance line below is written so it maps to one test. Workflow per line: write the failing test (red commit), make it pass (green commit), clean up (refactor commit). Incubyte's Bee plugin (`/bee:sdd`) drives each slice from this file.

## 1. Outcome and non-goals

- **User problem:** people need to find upcoming events and book tickets without being oversold or double-charged; admins need to manage events and capacity.
- **Success signals:**
  - 0 oversold seats in the concurrency test and the k6 flash-sale run.
  - Every business rule in the brief has at least one failing-first test in git history.
  - Backend line coverage of 90% or more on `services/` and `repositories/`.
  - p95 under 200 ms for `POST /book` at 50 concurrent users on one event (local Docker, assumed target).
- **Out of scope (V2):** seat maps, payments, waiting room, Kafka relay, a real email provider (reset links go to a dev log mailer).
- **Added 2026-12-12:** refresh tokens (rotating, httpOnly cookie), forgot/reset password, Redis sliding-window rate limits per IP and per account.

## 2. Assumptions

1. Monorepo (pnpm + Turborepo): `apps/api` (Express + TS), `apps/web` (React + Vite + Tailwind), `packages/shared` (zod schemas and DTO types used by both).
2. PostgreSQL 16; SQL migrations with `node-pg-migrate`; queries with `pg`, no ORM (keeps the SQL in section 7 of the architecture visible and testable).
3. Redis is optional and comes last; nothing depends on it for correctness.
4. Auth is a JWT bearer token; there is no cookie session.
5. Admin accounts come from a seed script, never from the API.
6. Tests: Vitest + Supertest (api), Testcontainers Postgres for integration, Vitest + Testing Library (web), Playwright (E2E), k6 (load).

Open questions, with the default I will use unless told otherwise:
- **Q1.** Does `GET /api/events` require login? The brief marks it "Protected", so the default is yes.
- **Q2.** Does "search" return only upcoming events? Default: yes, unless a date range is given.
- **Q3.** Is the frontend Vite or Next.js? Default: Vite. The brief says SPA, and the Turbo starter's `apps/web` gets replaced.

## 3. Capability map

| Module | Responsibility | Depends on |
|---|---|---|
| `platform` | config, db pool, UnitOfWork, ClockPort, error envelope, logger, request id | none |
| `identity` | register, login, JWT, role middleware | platform |
| `catalog` | events CRUD, search, add seats, cache | platform, identity |
| `booking` | book, my bookings, cancel, idempotency | platform, identity, catalog |
| `holds` | hold, confirm, release, sweeper | booking |
| `audit` | event_log writes inside the same transaction | platform |
| `web` | SPA | api contract (`packages/shared`) |

Build order: platform, identity, catalog, booking (+ audit), web, holds, ops.

## 4. Error contract

`{ "error": { "code": "STRING_CODE", "message": "Human readable", "details": [...] } }`

| Status | Codes |
|---|---|
| 400 | `VALIDATION_FAILED` |
| 401 | `UNAUTHENTICATED`, `INVALID_CREDENTIALS` |
| 403 | `FORBIDDEN` (not admin) |
| 404 | `EVENT_NOT_FOUND`, `BOOKING_NOT_FOUND` (also for someone else's booking) |
| 409 | `EVENT_CODE_TAKEN`, `EMAIL_TAKEN`, `NOT_ENOUGH_SEATS`, `EVENT_STARTED`, `TICKET_CAP_EXCEEDED`, `ALREADY_CANCELLED`, `HOLD_EXPIRED`, `EVENT_HAS_BOOKINGS`, `HOLD_ALREADY_ACTIVE`, `EVENT_MODIFIED` |
| 422 | `IDEMPOTENCY_KEY_REUSED` |
| 429 | `RATE_LIMITED` |

## 5. Vertical slices

Each slice: migration + repository + service + route + tests, then UI where marked. Sizes: S (1 to 3 files), M (3 to 5 files).

### Slice 0: Platform skeleton (S)
- **Scope:** `apps/api` scaffold, config from env (zod), pg pool, migrations runner, error middleware, `/health`, `/ready`, Testcontainers helper, CI workflow running lint, typecheck and tests.
- **Acceptance:**
  - [x] `GET /health` returns 200 `{ status: "ok" }`.
  - [x] `GET /ready` returns 503 when the DB is unreachable and 200 when it is reachable.
  - [x] An unknown route returns 404 in the error envelope.
  - [x] A thrown unexpected error returns 500 with no stack trace in the body.
  - [x] The app refuses to start when `JWT_SECRET` is missing or shorter than 32 bytes.

### Slice 1: Register (S)
- **Endpoint:** `POST /api/auth/register` `{ name, email, password }`, which returns 201 `{ user, token }`.
- **Acceptance:**
  - [ ] A valid body creates a USER and returns a token; the stored password is a bcrypt hash.
  - [ ] An email already used (any case) returns 409 `EMAIL_TAKEN`.
  - [ ] A body containing `role: "ADMIN"` returns 400 (unknown field); no admin is ever created.
  - [ ] Bad email, or a password shorter than 8 characters, returns 400 with field details.
  - [ ] A `USER_REGISTERED` event_log row is written in the same transaction.

### Slice 2: Login + auth middleware (S)
- **Endpoint:** `POST /api/auth/login`, which returns 200 `{ user, token }`; `GET /api/auth/me`.
- **Acceptance:**
  - [ ] Correct credentials return a token with `sub` and `role`, expiring in 1 hour.
  - [ ] A wrong password and an unknown email both return 401 `INVALID_CREDENTIALS` with the same message.
  - [ ] A protected route with no token, a bad token or an expired token returns 401.
  - [ ] An admin route called by a USER returns 403.
  - [ ] More than 5 logins per minute from one IP returns 429 with `Retry-After`.

### Slice 3: Create event (admin) (M)
- **Endpoint:** `POST /api/events`.
- **Acceptance:**
  - [ ] An admin with a valid body gets 201, and the event has id, code, name, venue, category, startsAt, price and seatsAvailable.
  - [ ] A duplicate `eventCode` (any case) returns 409 `EVENT_CODE_TAKEN`, and no row is added.
  - [ ] Invalid category, negative price, negative or non-integer seats, or a past `startsAt` returns 400.
  - [ ] A non-admin gets 403.
  - [ ] An `EVENT_CREATED` row is logged.

### Slice 4: List and get events (S)
- **Endpoints:** `GET /api/events` (upcoming only, sorted by `startsAt`, paginated), `GET /api/events/:id`.
- **Acceptance:**
  - [ ] Only events with `startsAt > now` are listed, soonest first.
  - [ ] `limit` defaults to 20 and is capped at 50; `page` works.
  - [ ] An unknown id returns 404 `EVENT_NOT_FOUND`; a non-UUID id returns 400.

### Slice 5: Search events (M)
- **Endpoint:** `GET /api/events/search?q=&venue=&category=&from=&to=&minPrice=&maxPrice=`.
- **Acceptance:**
  - [ ] `q` matches the name case-insensitively and partially.
  - [ ] Venue, category, date range and price range each filter correctly and combine with AND.
  - [ ] `from > to` or `minPrice > maxPrice` returns 400.
  - [ ] User input reaches SQL only as parameters (a test with `'; DROP TABLE` finds nothing and drops nothing).

### Slice 6: Update and delete event (admin) (M)
- **Endpoints:** `PUT /api/events/:id`, `DELETE /api/events/:id`.
- **Acceptance:**
  - [ ] Update to another event's code returns 409 `EVENT_CODE_TAKEN`; update keeping its own code succeeds.
  - [ ] A price change does not change `totalPrice` on existing bookings.
  - [ ] Delete with no active bookings soft-deletes (204, hidden from lists, history kept) and logs `EVENT_DELETED`.
  - [ ] `seatsAvailable` in a PUT body returns 400; stale `version` returns 409 `EVENT_MODIFIED`.
  - [ ] Delete with HELD or CONFIRMED bookings returns 409 `EVENT_HAS_BOOKINGS`.
  - [ ] Non-admin gets 403 on both.

### Slice 7: Add seats (admin) (S)
- **Endpoint:** `POST /api/events/:id/add-seats` `{ seats }`.
- **Acceptance:**
  - [ ] `{ seats: 50 }` raises `seatsAvailable` by exactly 50 and logs `SEATS_ADDED`.
  - [ ] 0, negative, decimal or a string returns 400 and seats are unchanged.
  - [ ] Non-admin gets 403; unknown event gets 404.

### Slice 8: Book tickets (M) — core rules
- **Endpoint:** `POST /api/events/:id/book` `{ tickets }`, optional `Idempotency-Key`.
- **Acceptance:**
  - [ ] `{ tickets: 2 }` returns 201, seats drop by 2, and the booking stores user, event, tickets, unitPrice, totalPrice = price x 2, createdAt, and status CONFIRMED.
  - [ ] `tickets` of 0, -1, 1.5, "2" or missing returns 400, and seats are unchanged.
  - [ ] Tickets greater than seats left returns 409 `NOT_ENOUGH_SEATS`, and seats are unchanged.
  - [ ] An event whose `startsAt <= now` (FakeClock) returns 409 `EVENT_STARTED`, and seats are unchanged.
  - [ ] Over `maxTicketsPerUser` (counting existing CONFIRMED and HELD) returns 409 `TICKET_CAP_EXCEEDED`, and seats are unchanged.
  - [ ] Concurrency: 50 parallel requests of 1 ticket against 10 seats give exactly 10 successes and 40 `NOT_ENOUGH_SEATS`, and seats end at 0.
  - [ ] Idempotency: the same key and body twice gives one booking, with the same response both times. Same key, different body returns 422.
  - [ ] Booking and `BOOKING_CONFIRMED` log commit together (forcing the log insert to fail leaves no booking and unchanged seats).

### Slice 9: My bookings (S)
- **Endpoint:** `GET /api/bookings/me`.
- **Acceptance:**
  - [ ] Returns only the caller's bookings, newest first, with event name, startsAt and status.
  - [ ] Each item has `canCancel`, true only when CONFIRMED and the event has not started.

### Slice 10: Cancel booking (M)
- **Endpoint:** `POST /api/bookings/:id/cancel`.
- **Acceptance:**
  - [ ] Owner cancel before start sets CANCELLED, returns the seats, and logs `BOOKING_CANCELLED`.
  - [ ] Another user's booking returns 404 `BOOKING_NOT_FOUND`, and nothing changes.
  - [ ] A second cancel returns 409 `ALREADY_CANCELLED`, and the seats are not returned twice.
  - [ ] Cancel after the event started returns 409 `EVENT_STARTED`.
  - [ ] Two parallel cancels of the same booking return the seats exactly once.

### Slice 11: Frontend core (M, split per page)
- **Pages:** Login, Register, Events (list + search/filter), Event detail with Book, My Bookings, Admin (event form, delete, add seats).
- **Acceptance:**
  - [ ] Book button is disabled with a reason ("Sold out" / "Started") when `seatsAvailable = 0` or `startsAt <= now`.
  - [ ] Ticket picker limits are 1 to min(seats left, cap); the button is disabled while the request is in flight; one idempotency key per attempt.
  - [ ] API error codes show as inline messages; the form keeps what the user typed.
  - [ ] Cancel is shown only when `canCancel`; a confirm dialog appears before cancelling.
  - [ ] Admin routes are hidden for USER, and a direct URL redirects.
  - [ ] Loading, empty and error states on every list; works at 360 px and at desktop widths.
  - [ ] Playwright: register, search, book 2, see in My Bookings, cancel. Admin: create event, add seats.

### Slice 13: QR tickets and door check-in (extra) (M)
- **Endpoints:** `GET /api/bookings/:id/ticket`, `POST /api/events/:id/check-in` (admin). Design: ARCHITECTURE.md §9a.
- **Acceptance:**
  - [x] A confirmed booking returns a stable signed code `KATA1.<id>.<mac>`; a hold returns 409 `TICKET_NOT_AVAILABLE`; another user's booking returns 404.
  - [x] First scan admits (200, holder name, party size, time, `isFirstScan: true`) and logs `TICKET_CHECKED_IN`.
  - [x] Re-entry: later scans still admit (200) with `isFirstScan: false`, the first scan time and `scanCount`; the owner can still view and download the ticket.
  - [x] Forged or tampered code returns 404 `TICKET_NOT_FOUND`; another event's ticket 409 `TICKET_WRONG_EVENT`; cancelled 409 `TICKET_NOT_VALID`; non-admin 403.
  - [x] 8 simultaneous scans: all admitted, exactly one first scan, counts 1 to 8.
  - [x] A checked-in booking cannot be cancelled (409 `BOOKING_CHECKED_IN`).
  - [ ] Web: ticket view with QR and download; admin scanner per event (camera with typed fallback).

### Slice 12: Holds (extra) (M)
- **Endpoints:** `POST /api/events/:id/hold`, `POST /api/bookings/:id/confirm`, `POST /api/bookings/:id/release`, plus the sweeper.
- **Acceptance:**
  - [ ] Hold takes seats, returns HELD with `expiresAt = now + 5 min`, and logs `BOOKING_HELD`.
  - [ ] A second live hold on the same event by the same user returns 409 `HOLD_ALREADY_ACTIVE`.
  - [ ] Confirm before expiry sets CONFIRMED; confirm at or after expiry (FakeClock +5 min) returns 409 `HOLD_EXPIRED`.
  - [ ] Release returns the seats once and logs `HOLD_RELEASED`.
  - [ ] Sweeper: expired holds become EXPIRED, their seats return, and `HOLD_EXPIRED` is logged; running two sweepers in parallel returns the seats once.
  - [ ] Confirm racing the sweeper on the same hold: exactly one wins, and seats are consistent.
  - [ ] UI shows a 5:00 countdown and releases on leave.

### Slice 13: Cache + Redis (S)
- **Acceptance:**
  - [ ] With no `REDIS_URL` the app runs, and `NoopCache` is used.
  - [ ] With Redis, a repeated list query is served from the cache; an admin write bumps the version and the next read is fresh.
  - [ ] Booking does not invalidate the cache.
  - [ ] Redis down at runtime: requests still succeed from Postgres (cache errors are logged, not thrown).

### Slice 14: Ops (S)
- **Acceptance:**
  - [ ] `docker compose up` starts api, web, postgres and redis; a seed creates an admin and sample events.
  - [ ] GitHub Actions run lint, typecheck, unit, integration and web tests on each push, and upload the coverage report.
  - [ ] Deployed (API + DB + SPA) with the live link in the README.
  - [ ] k6 flash-sale script: 0 oversold, with p95 reported.

## 6. Telemetry

Questions on-call would ask:
1. Why did a booking fail? Log `booking.rejected` with `reason` code and `event_id`.
2. Is a hot event saturating the DB? Log `db.lock_timeout`; pool wait time.
3. Are holds leaking? Log `holds.swept` count per run.

Logs: `pino`, JSON, with `request_id` on every line. No tokens, passwords or bodies from auth routes.

## 7. Deliverables checklist (from the brief)

- [ ] README: overview, setup (api + web), screenshots, **"My AI Usage"** section, link to the test report
- [ ] Test report committed (Vitest JSON/HTML + coverage summary)
- [ ] `prompts/` with **raw, unedited** exports of every AI session, this one included
- [ ] AI co-author trailer, after two blank lines, on every AI-assisted commit
- [ ] Red, green, refactor visible in the commit history
- [ ] Live deployment link (bonus)

## 8. Review gates

- After each slice: `/spec-review` against this file and the architecture doc.
- After slice 10 and at the end: `/improve-codebase-architecture` on `apps/api` (module depth, ports, coupling).
- Before submit: `/verify`.
