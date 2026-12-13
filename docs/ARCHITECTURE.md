# Event Ticket Booking System: Design Notes

> v2. Revised after research on how BookMyShow and Ticketmaster style systems handle
> holds and overselling. The changes from v1 and the reasons for them are listed in
> section 17.

## 1. Goal

A full-stack app where users browse and book event tickets, and admins manage events.
Built test-first (red, green, refactor), with clean, layered code that can be explained line by line.

Stack: Node.js + TypeScript + Express, PostgreSQL, optional Redis, React + Tailwind.

## 2. Core principle

PostgreSQL is the single source of truth. Redis only makes things faster.

- Every decision that matters (seat count, bookings, holds, users) is made in PostgreSQL,
  and is backed by a database constraint as well as application code.
- The app must run fully without Redis. If `REDIS_URL` is not set, it uses a no-op cache and in-memory rate limiting.
- With Redis, list and search responses are cached and rate-limit counters are shared across API instances.
- Redis never decides whether a seat can be sold. It holds no copy of seat counts or holds.

Why: Redis is fast but not the place to store money or seats. If Redis restarts or is missing, nothing is lost and no seat is oversold.

### Why not Redis seat locks like BookMyShow?

BookMyShow-style designs lock **individual seats** (seat A12 for show X) with `SET key NX PX 300000`.
That fits a seat map, where thousands of separate keys are contended one by one.
Our inventory is a **count** per event (general admission: "120 seats left"). A count has one hot row,
and a single conditional `UPDATE` on that row is atomic, needs no second store, and cannot drift
out of sync with Postgres. A Redis lock would add a second source of truth that we would then have to reconcile.
If seat maps are ever added (section 16), seat-level holds become worth revisiting.

## 3. What lives where

| Data | Source of truth | Redis (optional) |
|---|---|---|
| Users, events, bookings | PostgreSQL | Not used |
| Seats available | PostgreSQL, conditional update + `CHECK (seats_available >= 0)` | Never |
| 5-minute hold | PostgreSQL (`status = 'HELD'`, `expires_at`) | Never |
| Idempotency keys | PostgreSQL, unique `(user_id, key)` | Not used |
| Event list and search | PostgreSQL | Cache with short expiry |
| Rate limiting | In-memory store | Shared Redis store |
| Action log | PostgreSQL, same transaction | Not used |

## 4. Architecture

```
React SPA (Tailwind)
   |
Express API (TypeScript)
   |-- middleware: request id, JWT auth, role check, rate limit, validation (zod), error handler
   |-- routes -> controllers -> services -> repositories
   |                              |
   |                         ports (interfaces)
   |                         |-- CachePort -> RedisCache | NoopCache
   |                         |-- ClockPort -> SystemClock | FakeClock (tests)
   |                         |-- UnitOfWork -> runs a callback in one pg transaction
   |
PostgreSQL: users, events, bookings, idempotency_keys, event_log
Redis (optional): cache, rate-limit counters
```

Layer responsibilities:

- **Routes / controllers:** read the request, call a service, return a response. No business rules.
- **Services:** all business rules (ticket count, past events, cancellation, holds, caps).
- **Repositories:** all SQL. Services never write SQL directly.
- **Ports:** interfaces the services depend on, so implementations can be swapped (SOLID: dependency inversion).
- **UnitOfWork:** a service asks for a transaction (`uow.run(async (repos) => ...)`) without knowing about `pg`. This keeps services testable with fakes and keeps transaction boundaries in the service where the business rule lives.

### One clock, everywhere

`ClockPort` is the **only** source of "now". Repositories never call SQL `now()` for a business rule;
the service passes `clock.now()` in as a parameter (`starts_at > $now`, `expires_at > $now`).
`now()` is only used for audit columns like `created_at`.

Why: if the service checks time with `FakeClock` but the SQL uses `now()`, unit tests pass while
the real query decides differently. One clock means the "event started" and "hold expired" rules
are tested exactly as they run.

## 5. Data model

All timestamps are `timestamptz` stored in UTC. Money is integer minor units (paise), never floats.

Full column-level schema: [db-design.json](./db-design.json) (v1.2.0).

**users:** id, name, email (unique, case-insensitive via `lower(email)` index), password_hash, role (`USER` | `ADMIN`), token_version (bumped on logout or role change, checked against the JWT), created_at

**events:** id, event_code (unique among non-deleted, case-insensitive), name, venue, category (`concert` | `conference` | `sports` | `theatre`), starts_at, ticket_price_paise (0 to 10,000,000), capacity (1 to 100,000), seats_available (`CHECK 0 <= seats_available <= capacity`), max_tickets_per_user, created_by, version (optimistic lock for admin edits), created_at, updated_at, deleted_at (soft delete)

**bookings:** id, user_id, event_id (FK `ON DELETE RESTRICT`), tickets (1 to 50), unit_price_paise, total_price_paise (bigint), status (`HELD` | `CONFIRMED` | `CANCELLED` | `RELEASED` | `EXPIRED`), expires_at (only for HELD, `CHECK` that it is set iff HELD), checked_in_at + checked_in_by (first door scan, set together, only on CONFIRMED), scan_count (scans so far; re-entry allowed), created_at, updated_at

**Invariant (asserted in tests):** `capacity - seats_available = sum(tickets) of HELD + CONFIRMED bookings`. Drift means seats were lost or returned twice.

**Lock order:** every transaction that touches both tables locks the `events` row first, then `bookings`. Transactions are retried up to 3 times on deadlock (`40P01`) or serialization failure (`40001`).

**seats_available is never written by `PUT /events/:id`.** Only book, cancel, release, the sweeper and `add-seats` change it, each through a conditional `UPDATE`.

**Roles:** `migrator` owns the schema; the API runs as `app_user` with no DDL and only `INSERT, SELECT` on `event_log`, so the log is append-only by grant, not by promise. RLS is enabled with no policies so a Supabase REST API cannot read the tables.

**idempotency_keys:** user_id, key, request_hash, response_status, response_body, created_at; primary key `(user_id, key)`

**event_log:** id, type, entity_type, entity_id, actor_user_id, payload (jsonb), created_at

Indexes:

- `events (starts_at)` for "upcoming" lists; `events (category, starts_at)` for filtered search.
- `bookings (user_id, created_at desc)` for "my bookings".
- `bookings (expires_at) WHERE status = 'HELD'`: partial index so the expiry sweep only scans live holds.
- `UNIQUE bookings (user_id, event_id) WHERE status = 'HELD'`: a user can have at most one live hold per event.

Price is stored on the booking at booking time, so later price changes do not affect past bookings.

## 6. Business rules

1. Event code is unique on both create and update, case-insensitive. A duplicate is rejected with a clear error (409). The unique index is the real guard; the service maps the `23505` error to 409.
2. Tickets must be a whole number, at least 1, and not more than seats available.
3. A failed booking never changes seats available.
4. An event that has already started cannot be booked.
5. Each booking stores user, event, tickets, total price (price at booking time x tickets), booking time and status.
6. Only the user who made a booking can cancel it, only more than 5 hours before the event starts (409 `CANCELLATION_CLOSED` inside that window, `EVENT_STARTED` after the start), never after the ticket was scanned (409 `BOOKING_CHECKED_IN`), and only once. Cancelling returns its tickets to seats available.
7. Registration always creates a USER. A user can never make themselves ADMIN through the API. Admins are created by a seed script.
8. Every invalid request gets a clear error in one envelope, `{ "error": { "code", "message", "details?" } }`, with the right status (400, 401, 403, 404, 409, 422, 429).
9. Someone else's booking returns 404, not 403, so booking ids cannot be probed.

Own additions (documented as decisions):

- Per-user ticket cap per event (`max_tickets_per_user`, default 10). Counts CONFIRMED **and** HELD tickets, so holds cannot be used to get around it.
- An event with active (HELD or CONFIRMED) bookings cannot be deleted; the admin gets a 409 explaining why. The FK `ON DELETE RESTRICT` backs this up.
- Admin can lower nothing below zero: `add-seats` only accepts a positive whole number.

## 7. Booking flow (prevents overselling)

All steps run in one short database transaction, with `lock_timeout = 2s` and `statement_timeout = 5s`
so a stuck request fails fast instead of holding a pool connection.

```sql
BEGIN;

-- 1. Take seats only if enough remain and the event has not started.
--    This also takes the row lock on the event, so concurrent bookings
--    for the same event queue here, one at a time.
UPDATE events
   SET seats_available = seats_available - $tickets
 WHERE id = $eventId
   AND seats_available >= $tickets
   AND starts_at > $now
RETURNING ticket_price_paise, max_tickets_per_user;
-- 0 rows -> look up the event once to return the right error
--           (404 not found / 409 started / 409 not enough seats). Nothing has changed.

-- 2. Per-user cap. Safe from races because we already hold the event row lock.
SELECT coalesce(sum(tickets), 0) FROM bookings
 WHERE user_id = $userId AND event_id = $eventId
   AND status IN ('CONFIRMED', 'HELD');
-- over the cap -> ROLLBACK (seats come back automatically) and return 409.

-- 3. Store the booking with the price at this moment.
INSERT INTO bookings (...) VALUES (...);

-- 4. Log the action.
INSERT INTO event_log (type, ...) VALUES ('BOOKING_CONFIRMED', ...);

COMMIT;
-- After commit: nothing. Bookings do not clear the list cache (see section 11).
```

Why this works: the database checks and subtracts in one step, so two users booking the last seat at the same time cannot both succeed. One update succeeds; the other returns 0 rows and is rejected. The `CHECK (seats_available >= 0)` constraint is a second line of defence if a future code path forgets the `WHERE`.

Why a conditional `UPDATE` and not `SELECT ... FOR UPDATE` then `UPDATE`: both are correct, but the conditional update holds the row lock for one statement instead of a round trip, and the number of returned rows is the answer. `SKIP LOCKED` is not used for claiming seats (it would skip the event row and wrongly report "sold out"); it is used only in the hold sweeper (section 9).

### Idempotency

`POST /book`, `/hold`, and `/confirm` accept an optional `Idempotency-Key` header.
Inside the same transaction, the API inserts `(user_id, key, request_hash)` first:

- New key: run the booking, store the response, commit.
- Same key, same body: return the stored response. No second booking.
- Same key, different body: 422.

Why: a double click, a mobile retry, or a proxy retry after a timeout must not create two bookings. The frontend also disables the button while the request is in flight, but the server cannot rely on that.

## 8. Cancellation flow

One transaction:

```sql
UPDATE bookings b
   SET status = 'CANCELLED', updated_at = now()
  FROM events e
 WHERE b.id = $bookingId
   AND b.user_id = $userId
   AND b.status = 'CONFIRMED'
   AND e.id = b.event_id
   AND e.starts_at > $now
RETURNING b.event_id, b.tickets;
-- 0 rows -> load once to pick the error: 404 (missing or not yours), 409 already cancelled, 409 event started.

UPDATE events SET seats_available = seats_available + $tickets WHERE id = $eventId;
INSERT INTO event_log (type, ...) VALUES ('BOOKING_CANCELLED', ...);
```

The status change is the guard: seats are returned **only** when this statement changed a row,
so a double-submitted cancel can never return the seats twice.

## 9. 5-minute hold (extra, after required features)

The required endpoint `POST /api/events/:id/book` stays as the brief describes: it confirms immediately.

Hold flow (the BookMyShow "you have 5:00 to pay" pattern, applied to a seat count):

1. `POST /api/events/:id/hold` takes the seats (same atomic update as section 7) and creates a HELD booking with `expires_at = $now + 5 minutes`. Returns `expires_at` so the UI can show a countdown.
2. `POST /api/bookings/:id/confirm` runs:
   ```sql
   UPDATE bookings SET status = 'CONFIRMED', expires_at = NULL
    WHERE id = $id AND user_id = $userId AND status = 'HELD' AND expires_at > $now
   RETURNING id;
   ```
   0 rows means the hold expired or was already used: 409 "hold expired".
3. `POST /api/bookings/:id/release` lets the user give the seats back early (closing the checkout screen calls it via `navigator.sendBeacon` when possible).
4. If the user leaves or does not confirm, the hold expires and the seats return.

### Expiry: correctness does not depend on the sweeper

- **Correctness** comes from `expires_at > $now` in the confirm statement. An expired hold can never be confirmed, even if nothing has cleaned it up yet.
- **Returning seats** is done by one sweep statement that changes status and returns seats in the same transaction, only for the rows it actually changed:

  ```sql
  WITH expired AS (
    SELECT id FROM bookings
     WHERE status = 'HELD' AND expires_at <= $now
     ORDER BY expires_at
     LIMIT 500
     FOR UPDATE SKIP LOCKED
  ), changed AS (
    UPDATE bookings b SET status = 'EXPIRED', expires_at = NULL
      FROM expired WHERE b.id = expired.id
    RETURNING b.event_id, b.tickets, b.id
  )
  UPDATE events e SET seats_available = e.seats_available + s.total
    FROM (SELECT event_id, sum(tickets) AS total FROM changed GROUP BY event_id) s
   WHERE e.id = s.event_id;
  -- plus HOLD_EXPIRED rows in event_log
  ```

- The sweep runs in two places:
  1. **Inline, scoped to one event**, at the start of a hold or book on that event, so a sold-out event frees expired seats exactly when someone needs them.
  2. **On a timer** (`setInterval` every 30 seconds in the API process), so seats return even when nobody is booking. `SKIP LOCKED` lets several API instances run it at once without returning the same hold twice.

v1 swept "before any booking or seat read". That turned every `GET /events` into a write, broke caching, and put write contention on the read path. v2 never writes on reads.

## 9a. Tickets and door check-in

Each CONFIRMED booking has one QR ticket for the whole party (`tickets` people). Re-entry is allowed: guests can step out and come back on the same QR. The owner can always view and download it, scanned or not.

**The code.** `KATA1.<bookingId>.<mac>`, where `mac` is the first 128 bits of `HMAC-SHA256(JWT_SECRET, "ticket:v1:" + bookingId)`, base64url. Nothing is stored per ticket: the server can always recompute it, and nobody can forge one for a booking id they guessed. The `ticket:v1:` prefix keeps the MAC apart from JWT signatures that share the secret. `KATA1` versions the format.

- `GET /api/bookings/:id/ticket` (owner): `{ ticket: { bookingId, code, tickets, checkedInAt } }`. A HELD booking returns 409 `TICKET_NOT_AVAILABLE` (a hold is not a ticket yet); someone else's booking returns 404.
- `POST /api/events/:id/check-in` (admin), body `{ code }`: verify the MAC (constant-time), then one statement:

```sql
UPDATE bookings b
   SET scan_count    = b.scan_count + 1,
       checked_in_at = coalesce(b.checked_in_at, $now),
       checked_in_by = coalesce(b.checked_in_by, $admin)
  FROM users u
 WHERE b.id = $bookingId AND b.event_id = $eventId AND b.status = 'CONFIRMED'
   AND u.id = b.user_id
RETURNING b.id, b.tickets, u.name, b.checked_in_at, b.scan_count;
```

One row means let them in: 200 `{ checkIn: { bookingId, tickets, holderName, checkedInAt, isFirstScan, scanCount } }`, and `TICKET_CHECKED_IN` is logged with the scan number. `checkedInAt` is always the first scan. `isFirstScan: false` tells the admin this ticket was used before (re-entry, or a shared screenshot worth a look). The row lock makes exactly one concurrent scan see `scan_count = 1` (tested with 8 parallel scans).

Zero rows: read the booking once to pick the answer.

| Case | Response |
|---|---|
| Bad format or wrong MAC | 404 `TICKET_NOT_FOUND` (same answer for forged and unknown) |
| Ticket for another event | 409 `TICKET_WRONG_EVENT` |
| Cancelled, released or expired | 409 `TICKET_NOT_VALID` |

A scanned booking cannot be cancelled (409 `BOOKING_CHECKED_IN`). `CHECK (checked_in_at IS NULL OR status = 'CONFIRMED')` and `CHECK ((scan_count = 0) = (checked_in_at IS NULL))` back this up in the database (migrations 011, 012).

The scanner page uses the browser's `BarcodeDetector` with the camera where available, and falls back to typing the code.

The ticket response also carries `eventId` and `holderName`, so the ticket page renders from one call plus the event.

## 9b. Event photos (object storage)

One photo per event: `PUT /api/events/:id/image` (admin), raw body, `Content-Type` image/jpeg, image/png or image/webp, at most 5 MB.

- The API sniffs the leading bytes and refuses anything that is not what the header claims (415 `UNSUPPORTED_IMAGE`). SVG and GIF are refused; SVG can carry script.
- The event is checked before upload, so a bad id stores nothing. The object key is `events/<eventId>/<uuid>.<ext>`: never guessable, never overwritten, safe to cache forever.
- `events.image_url` (migration 013) keeps only the public URL. Setting it does not bump `version`, so an open edit form still saves.
- Storage is a port (`ObjectStorage`). `S3Storage` signs requests with SigV4 using `node:crypto` (no AWS SDK) and talks path-style, which MinIO needs and S3 accepts. Dev runs MinIO from `docker-compose.yml`; production sets `S3_ENDPOINT` to AWS S3 and `S3_PUBLIC_URL` to the bucket or a CDN. No config means uploads answer 503 `STORAGE_UNAVAILABLE` and the rest of the app works.
- Why through the API and not a presigned browser upload: one request, the server validates bytes before they are stored, and no CORS setup on the bucket. At 5 MB and admin-only traffic the extra hop costs nothing that matters.

## 10. Action log (event-driven design)

Every state change writes a row to `event_log` inside the same transaction as the change. This is the transactional outbox pattern: if the change fails, the log entry is rolled back too, so the log always matches the real data.

Event types:

- USER_REGISTERED
- EVENT_CREATED, EVENT_UPDATED, EVENT_DELETED
- SEATS_ADDED
- BOOKING_HELD, BOOKING_CONFIRMED, BOOKING_CANCELLED, HOLD_RELEASED, HOLD_EXPIRED
- TICKET_CHECKED_IN

Future step (not built): a relay that reads the log and publishes to a message broker such as Kafka, for notifications or analytics. Consumers would have to treat messages as at-least-once and dedupe on `event_log.id`.

## 11. Caching

- Cached: `GET /api/events` and `GET /api/events/search`, keyed by the normalized query, with a short expiry (15 seconds).
- Never cached: seats used for a booking decision, bookings, user data.
- **Admin writes** (create, update, delete, add seats) clear the event cache, using a version number in the key (`events:v{n}:{queryHash}`) so clearing is one `INCR`, not a scan.
- **Bookings and cancels do not clear the cache.** During a busy sale every booking would otherwise wipe the cache, and the next burst of reads would all hit Postgres at once (thundering herd). The list may show a seat count up to 15 seconds old; that is acceptable because the booking itself is always checked against Postgres. The UI labels the count "about N left" and shows the real result after booking.
- Without Redis, `NoopCache` simply never returns a hit.

## 12. Security

- Passwords hashed with bcrypt (cost 12). Login returns the same error for unknown email and wrong password.
- JWT (HS256, 1 hour expiry, secret from env, at least 32 bytes) on protected routes; role check middleware for admin routes. The JWT carries `sub` and `role`; the role is re-read from the database for admin routes so a demoted admin loses access straight away.
- The access token is sent as a `Bearer` header and kept in memory only. The refresh token is an HttpOnly, `SameSite=Strict` cookie scoped to `/api/auth`, rotated on every use; refresh and logout also check `Origin` against `APP_URL`. Full list: [SECURITY.md](SECURITY.md).
- Rate limiting: login and register 5 per minute per IP; hold and book 20 per minute per user; everything else 120 per minute per user. Over the limit returns 429 with `Retry-After`.
- Input validated at the edge with zod; unknown fields rejected; page size capped at 50.
- `helmet` headers, CORS allowlist from env, request body limit 10 KB.
- Errors never include SQL, stack traces or internal ids. Details are logged server-side with the request id.

## 13. API endpoints

Auth: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`

Events (protected, except the first page of `GET /api/events`, which is public): `GET /api/events`, `GET /api/events/search`, `GET /api/events/:id`, `POST /api/events` (admin), `PUT /api/events/:id` (admin), `DELETE /api/events/:id` (admin), `POST /api/events/:id/add-seats` (admin), `PUT /api/events/:id/image` (admin)

Bookings (protected): `POST /api/events/:id/book`, `GET /api/bookings/me`, `POST /api/bookings/:id/cancel`

Holds (extra): `POST /api/events/:id/hold`, `POST /api/bookings/:id/confirm`, `POST /api/bookings/:id/release`

Tickets (extra): `GET /api/bookings/:id/ticket`, `POST /api/events/:id/check-in` (admin)

Ops: `GET /health` (process up), `GET /ready` (database reachable)

## 14. Testing strategy

- **Unit tests:** services with fake repositories and `FakeClock`. Most business rules are tested here.
- **Integration tests:** API + real PostgreSQL (a throwaway database per test run, via Testcontainers or the CI service container). Includes:
  - 50 concurrent requests for the last 10 seats: exactly 10 tickets sold, `seats_available = 0`, never negative.
  - Confirm and expiry racing on the same hold: exactly one wins, seats are returned at most once.
  - Double cancel: seats returned once.
  - Same `Idempotency-Key` sent twice: one booking.
- **Frontend tests:** Vitest + Testing Library for the key components (Book button disabled when sold out or started, cancel button visibility, hold countdown).
- **E2E:** Playwright for register, book, cancel, and admin create event.
- **Load:** one k6 script for a flash sale on one event, checking no overselling and reporting p95 latency.

Commit pattern: one failing test (red), the code to pass it (green), then cleanup (refactor), each as its own commit.

## 15. Build order

1. Register and login, with tests
2. Events CRUD, unique code, search
3. Booking and cancellation with the atomic update, idempotency
4. Action log in the same transaction
5. CachePort with NoopCache, then RedisCache
6. Frontend
7. Holds and sweeper (if time allows)
8. Docker Compose (api, postgres, redis), CI, deployment

## 16. Out of scope (future work)

- Seat sections and price bands with a visual seat map. Sections fit the same model as a count per section (`event_sections` rows, same conditional update). A full seat map would need seat-level holds.
- Payments. The hold flow is shaped for them: create a payment intent at hold time, confirm on the provider webhook, keyed by the booking id for idempotency.
- Virtual waiting room for very large on-sales. Until then, per-user rate limits and the per-event row lock are the back-pressure.
- Message broker relay for the action log.

## 17. Changes from v1 and why

| # | Change | Why |
|---|---|---|
| 1 | One clock: `$now` from `ClockPort` in every time-based SQL rule | v1 tested time with `FakeClock` but checked `starts_at > now()` in SQL, so the tests and the real query could disagree |
| 2 | Expiry sweep never runs on reads; runs inline per event on book/hold and on a 30 s timer with `SKIP LOCKED` | v1 made every list read a write, which killed caching and added contention |
| 3 | Confirm checks `expires_at > $now` in the `UPDATE` | an expired hold can never be confirmed, even if the sweeper is late |
| 4 | Every state change is a conditional `UPDATE ... WHERE status = ...`, seats move only when a row changed | stops confirm-vs-expire and double-cancel races from returning seats twice |
| 5 | `Idempotency-Key` on book, hold, confirm | retries and double clicks must not create duplicate bookings |
| 6 | Per-user cap counts HELD too, checked after the event row lock; one live hold per user per event (partial unique index) | closes a race on the cap and stops one user hoarding seats with repeated holds |
| 7 | DB constraints: `CHECK (seats_available >= 0)`, `CHECK (tickets >= 1)`, unique `lower(event_code)`, FK `RESTRICT` | the database enforces the invariants even if app code has a bug |
| 8 | Bookings do not clear the list cache; admin writes bump a cache version | avoids a cache stampede during a busy sale |
| 9 | Money in integer paise, times in `timestamptz` UTC | float rounding and timezone bugs in totals and "has the event started" |
| 10 | `lock_timeout` / `statement_timeout`, health and ready endpoints | a hot event fails fast instead of draining the connection pool |
| 11 | Dropped the Redis hold pre-check | a second copy of hold state is a second source of truth; Postgres is fast enough for count-based inventory |

## 18. Five ways this design could fail, and the fix for each

| # | Failure | What goes wrong | Fix (in this design) |
|---|---|---|---|
| 1 | **Clock drift between layers** | Service says "not started", SQL `now()` says "started" (or tests pass with `FakeClock` while prod behaves differently). Bookings near the start time succeed or fail at random. | Single `ClockPort`; `$now` passed into every time rule; DB `now()` only for audit columns. Integration tests run with a fixed clock. |
| 2 | **Hold state races** (confirm vs expire, sweeper on two instances, double cancel) | Seats returned twice, so `seats_available` grows past real capacity: the mirror image of overselling. | Every transition is one conditional `UPDATE` on `status`; seats are added back only from rows that statement changed; sweeper uses `FOR UPDATE SKIP LOCKED`. Race tests in the integration suite. |
| 3 | **Retries create duplicates** | Client times out after the server committed, retries, gets a second booking and is charged twice in a payment world. | `Idempotency-Key` stored in the same transaction; button disabled while in flight; one live hold per user per event. |
| 4 | **Hold abuse / inventory hoarding** | A script holds every seat for 5 minutes, lets it expire, repeats. Real users see "sold out". | Per-user cap counts HELD; one live hold per user per event; strict rate limit on `/hold`; holds released on early exit. Future: CAPTCHA or waiting room. |
| 5 | **Hot event under a flash sale** | Every booking queues on one event row; slow transactions hold pool connections; the pool runs out and the whole API stalls, including reads. Cache clears on every booking make it worse. | Short transactions with no external calls inside; `lock_timeout` 2 s and `statement_timeout` 5 s; bounded pool (e.g. 20) with 429 load shedding; reads served from cache and not invalidated by bookings. Measured with the k6 flash-sale script. Next step if it is not enough: a Redis counter in front as an admission gate, with Postgres still the final check. |
