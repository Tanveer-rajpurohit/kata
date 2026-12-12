# Web, end-to-end and security test report (Phase 7)

Date: 2026-12-13. Scope: the Next.js app wired to the real API, event photos in object
storage, the 5-hour cancellation cutoff, Playwright end-to-end runs on desktop and a
phone, and a security pass over the new code.

## 1. Automated: Vitest + Supertest + Testcontainers

**Whole repo: 357 passed, 0 failed (48 files).** API and web `tsc --noEmit` clean,
`eslint --max-warnings 0` clean, `next build` succeeds.

| Suite | Result |
|---|---|
| unit: `canCancel` (5 h cutoff to the millisecond, scanned ticket refused) | pass |
| unit: SigV4 signer against the AWS "GET Object" example vector | pass |
| unit: config (`RATE_LIMITS=off` refused unless NODE_ENV is explicitly development or test) | pass |
| unit: web request schemas agree with the API rules (23 cases) | pass |
| integration: cancel inside 5 h is 409 `CANCELLATION_CLOSED`, seats stay sold | pass |
| integration: cancel just before the cutoff still works | pass |
| integration: My bookings reports `canCancel: false` after a door scan and inside the cutoff | pass |
| integration: event photo upload (admin only, 5 MB cap, magic-byte check, 415 on GIF/SVG, 503 without storage) | pass |

## 2. End-to-end: Playwright, real stack

Stack: Postgres 17, Redis 7, MinIO (all `docker compose`), API on :4000 with
`RATE_LIMITS=off`, web dev server on :3001. Projects: Desktop Chrome and Pixel 7.

**38 passed, 1 skipped (phone-only test on the desktop project), 0 failed.**

| Spec | Covers |
|---|---|
| `auth.spec.ts` | sign up, session survives reload, log out, field errors, taken email, wrong password without saying which half, `next=` return, member refused on the admin switch, forgot password does not reveal accounts |
| `browse-and-book.spec.ts` | visitor teaser sends Book to login, search, book 2, ticket with QR, cancel, hold countdown and confirm, release returns seats, one hold per event, per-person cap, no Cancel inside the last 5 hours |
| `admin.spec.ts` | create with a photo stored in MinIO, edit, add seats, delete, duplicate code error, non-image refused, member kept out of admin, door check-in admits, re-entry flagged, forged code refused, Cancel gone after the scan |
| `mobile.spec.ts` | bottom tab bar for visitors and members, pinned to the bottom edge, active tab marked |

Bugs the e2e run found and fixed:

- The Tickets stepper `<label>` wrapped the − and + buttons, so it labelled the first
  button and the number input had no accessible name.
- The admin event list was soonest-first and paginated, so an event a few weeks out
  could not be reached. It now has search.

Known flake: one phone run of "not cancellable inside the last 5 hours" timed out
waiting for the booking dialog; it passed on 3 reruns. Likely the 15 s live refetch
re-rendering the card under the click.

## 3. Security

| Check | Result |
|---|---|
| Secrets in tree and git history | none (only AWS's published `AKIAIOSFODNN7EXAMPLE` test vector) |
| Code review of the diff (upload, signer, cancel, config, web auth) | 0 critical, 0 high, 2 medium fixed |
| Open redirect `next=/\evil.com` after login | fixed: backslashes and control characters refused, origin checked |
| `RATE_LIMITS=off` with NODE_ENV unset | fixed: needs an explicit development or test NODE_ENV |
| Dev MinIO reachable from the LAN with the known root key | fixed: bound to 127.0.0.1 |
| `pnpm audit` | 13 advisories, all in dev or build tooling (eslint `cross-spawn`, testcontainers `glob`, Babel `browserslist`, node-pg-migrate `minimatch`); none on a runtime path that sees user input. Left for an override pass. |

## 4. How to rerun

```sh
docker compose up -d
DATABASE_URL=postgres://postgres:postgres@localhost:5433/tickets pnpm db:migrate
pnpm test                      # unit + integration (needs Docker for Testcontainers)
# API: NODE_ENV=development RATE_LIMITS=off PORT=4000 ... pnpm -C apps/api start
# Web: API_URL=http://localhost:4000 pnpm -C apps/web dev
pnpm test:e2e
```
