# Kata: event ticket booking

A ticket booking system built test-first for the Incubyte TDD kata. People browse
concerts, talks, matches and plays, book seats or hold them for five minutes, and get
a QR ticket. Organisers run events from an admin area and scan tickets at the door.

**Live:** web https://kata-bay.vercel.app · API https://kata-api-black.vercel.app
(`/health`, `/ready`, `/api/events`).

![Home page on desktop](docs/screenshots/hero-desktop.png)

<p>
  <img src="docs/screenshots/mobile-start.png" alt="Phone welcome screen with three stacked tickets" width="260">
  <img src="docs/screenshots/mobile-welcome.png" alt="Phone home page with the bottom tab bar" width="260">
  <img src="docs/screenshots/mobile-events.png" alt="Phone events list with search and category filters" width="260">
</p>

## What it does

**Members**

- Sign up, log in, reset a forgotten password. The access token lives in memory only;
  after a reload or reopening the app, the session comes back from an HttpOnly refresh
  cookie (7 days, rotated on every use). Every request waits for that one restore, so
  the first call after a reload is never sent logged out.
- Browse and search events by name, venue or category; filter by date, sort by price.
- Book up to 10 tickets per event, or **hold** seats for five minutes while deciding.
  A held seat can't be taken by anyone else; the hold confirms, gets released, or
  expires on its own.
- My tickets: every booking with its status, a QR ticket to show at the door, and a
  Cancel button.
- **Cancellation rules:** cancelling closes 5 hours before the event starts, and a
  ticket that has been scanned at the door can't be cancelled. The button disappears
  in both cases and the API refuses with `409 CANCELLATION_CLOSED` / `BOOKING_CHECKED_IN`.

**Admins**

- Dashboard with upcoming events, tickets sold, sales and nearly sold-out events,
  plus search across every event.
- Create, edit and delete events; add seats to a running event.
- Event photos uploaded to object storage (MinIO locally, AWS S3 in production).
- On phones the event list is one card per event, with a bottom bar for Events and
  Scan tickets.

![Admin dashboard](docs/screenshots/admin-dashboard.png)

### Extra: door check-in

Not in the brief. Each confirmed booking gets a signed QR code (HMAC, so it can't be
forged or edited). At the door the admin scans it with the phone camera or types the
Ref printed under it. The camera works in every browser: Android Chrome and recent
Safari read the QR natively (`BarcodeDetector`), everything else (Chrome on Windows,
older iPhones) through `jsQR`, loaded only on the scan page. A blocked camera gets
steps to allow it and a Try again button.

- **Let them in**: valid ticket, shows the holder's name and how many it admits.
- **Re-entry**: scanned before; still allowed, but flagged with the scan count so
  staff can spot a shared screenshot.
- **Not a Kata ticket / wrong event / cancelled**: refused with the reason.

The admitted counter and recent scans update live. Each event also has an **entry
log**: everyone let in, with the booking Ref, how many people that booking admitted and
when, plus the total of people inside (`GET /api/events/:id/check-ins`, admin only).

![Door scanner admitting a ticket](docs/screenshots/admin-scan-admit.png)

### Other extras

- **Seat holds** with a live countdown (above).
- **Idempotent booking**: every Book request carries an `Idempotency-Key`, so a double
  tap or a retry never books twice.
- **Rate limits** in Redis on sign-up, login, refresh, password reset and booking.
- **Phone layout** with a bottom tab bar and a welcome screen on first visit.
- **Dark mode**, installable app (manifest, service worker, offline page).
- **SEO and answer engines**: per-event metadata and Open Graph image, schema.org
  `Event` JSON-LD, `sitemap.xml`, `robots.txt`, and an `llms.txt` summary for AI agents.
- **Deployed on Vercel Hobby** (API as one bundled function in Singapore next to the
  Neon database) with a daily cron that sweeps expired holds and purges stale rows.

## Stack

| Part | Choice |
|---|---|
| API | Node 22, Express, PostgreSQL (`pg`), zod, Redis |
| Web | Next.js 16 (App Router), React 19, Tailwind v4, TanStack Query, Zustand |
| Storage | S3 API: MinIO in Docker locally, AWS S3 in production (same code, config only) |
| Tests | Vitest, Supertest, Testcontainers (real Postgres), Playwright |
| Repo | pnpm workspaces + Turborepo |

Design notes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), spec:
[docs/SPEC.md](docs/SPEC.md), schema: [docs/db-design.json](docs/db-design.json).

## Run it locally

Full walkthrough, troubleshooting and the team workflow: [CONTRIBUTING.md](CONTRIBUTING.md).

Needs Node 22.19+, pnpm and Docker.

```sh
pnpm install
docker compose up -d        # Postgres :5433, Redis :6379, MinIO :9000 (console :9001)
cp apps/api/.env.example apps/api/.env   # then set JWT_SECRET (32+ bytes)
cp apps/web/.env.example apps/web/.env.local
pnpm db:migrate
pnpm dev                    # API and web
```

The web app runs on http://localhost:3001. To make yourself an admin, sign up, then:

```sh
docker exec kata-dev-postgres-1 psql -U postgres -d tickets \
  -c "UPDATE users SET role = 'ADMIN' WHERE email = 'you@example.com'"
```

**Object storage.** The API speaks plain S3 (SigV4 signing written against AWS's own
test vectors), so MinIO and AWS differ only in env: `S3_ENDPOINT`, `S3_BUCKET`,
`S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL`. For AWS, leave
`S3_ENDPOINT` pointing at the regional endpoint and use an IAM user with `PutObject`
on that bucket only. Without a bucket configured, photo upload answers 503 and the
rest of the app works.

## Tests

```sh
pnpm test            # unit + integration, 368 tests (Docker needed for Testcontainers)
pnpm test:e2e        # Playwright, desktop + Pixel 7; start the stack first
```

For e2e, run the API with `NODE_ENV=development RATE_LIMITS=off` (the suite signs up
many accounts from one IP). Limits can't be turned off in production.

Reports, one per phase: [docs/test-reports](docs/test-reports/). The latest,
[05-web-e2e-and-security.md](docs/test-reports/05-web-e2e-and-security.md), covers
the full-stack Playwright run (38 passed) and the security pass.

The git history follows red, green: each feature has a `test(...)` commit with failing
tests, then a `feat(...)` or `fix(...)` commit that makes them pass.

## Documentation

| Doc | What it covers |
|---|---|
| [Contributing](CONTRIBUTING.md) | Setup from a fresh clone, test-first workflow, checks before a commit |
| [API app](apps/api/README.md) | Backend layers, entry points, scripts, every env variable |
| [Web app](apps/web/README.md) | Frontend map, env, checks |
| [Security](docs/SECURITY.md) | Every protection, where it lives in the code, and the test that proves it |
| [API reference](docs/API.md) | Every endpoint, auth, errors, rate limits, health routes |
| [Web app](docs/FRONTEND.md) | Structure, API proxy, dark mode, installable app, env |
| [Architecture](docs/ARCHITECTURE.md) | Design notes: data model, holds, overselling, caching |
| [Features and system design](docs/FEATURES-AND-SYSTEM-DESIGN.md) | Feature list and how they fit together |
| [Spec](docs/SPEC.md) | The kata brief as built |
| [Deploy](docs/DEPLOY.md) | API and web on Vercel Hobby, Neon, Upstash, the daily maintenance cron |
| [Test reports](docs/test-reports/) | Unit, integration and end-to-end runs |

## My AI Usage

I built this with **Claude Code** (Anthropic's CLI agent, Claude Opus) as a pair
programmer. How I used it:

- **Planning.** I wrote the requirements and constraints; Claude drafted the spec,
  vertical slices and architecture notes in `docs/`, and I edited them.
- **TDD loop.** For each slice I had it write the failing tests first and commit them,
  then the code to make them pass. I reviewed every diff before it was committed, and
  sent back changes where the rule or the design was wrong.
- **Frontend.** It built the screens from the design language I set, wired them to the
  API, and wrote the Playwright suite, which found two real bugs (an unlabelled input
  and unreachable admin events).
- **Review.** It ran a security review of the diff and `pnpm audit`; I chose which
  findings to fix.
- **Deploy and debugging.** It moved the API onto Vercel (esbuild bundle, region next
  to the database, cron route), and traced production bugs from logs: a font missing
  from git, a scanner that never asked for the camera outside Chrome on Android, and a
  refresh refused because of an origin mismatch.
- **Where it needed correction.** Picking dependencies without asking, timing issues
  in e2e tests, and copy that sounded generated. Business rules (the 5-hour cutoff,
  re-entry at the door) were my calls.

AI-assisted commits carry a `Co-Authored-By: Claude` trailer. The raw chat exports
are in [`prompts/`](prompts/).
