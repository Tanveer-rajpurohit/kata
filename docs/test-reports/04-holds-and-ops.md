# Holds and ops test report (Phases 5 and 6)

Date: 2026-12-12. Scope: 5-minute holds (hold, confirm, release, expiry sweeper, inline sweep),
least-privilege DB role, request ids, readiness, housekeeping.

## 1. Automated (Vitest + Supertest + Testcontainers)

**Whole repo: 282 passed, 0 failed (41 files).**

| Suite | Result |
|---|---|
| integration: holds (hold, cap, confirm, HOLD_EXPIRED at the instant, release once, sweeper, inline sweep) | pass |
| concurrency: booking-state-races (confirm vs sweeper, 5 parallel sweepers, cap under parallel bookings, cancel + book without deadlock) | pass |
| security: booking-ownership confirm/release by another user = 404 | pass |
| security: least-privilege-flow (every write path as app_user) | pass, after migration 010 |
| integration: maintenance (purge idempotency keys > 24 h, expired tokens > 1 day) | pass |
| integration: observability (X-Request-Id, unsafe incoming id replaced, /ready names the failed dependency) | pass |

Bug found by least-privilege-flow: app_user had no UPDATE on idempotency_keys, so every keyed
booking would have been a 500 in production. Fixed in migration 010.

## 2. Black-box curl, production-shaped

Migrations via `pnpm db:migrate` as the owner; the API connected as `app_user`.
`tests/api-curl/events.sh` (28/28) and `tests/api-curl/bookings.sh` (26/26) were re-run
against the app_user server with no permission errors. Script: `tests/api-curl/holds-and-ops.sh`.

| # Test | Expected | Got | Result | Detail |
|---|---|---|---|---|
| API connects as app_user | app_user | app_user | PASS | least privilege |
| hold 2 seats | 201 | 201 | PASS | status=HELD expiresAt=2026-12-12T05:59:29.953Z seats=8 |
| hold expires in 5 min | 300 | 300 | PASS | seconds, rounded |
| second live hold, same event | 409 | 409 | PASS | code=HOLD_ALREADY_ACTIVE |
| held tickets count toward cap (2+3>4) | 409 | 409 | PASS | code=TICKET_CAP_EXCEEDED |
| confirm someone else's hold | 404 | 404 | PASS | code=BOOKING_NOT_FOUND |
| confirm my hold | 200 | 200 | PASS | status=CONFIRMED expiresAt= seats=8 |
| confirm again | 409 | 409 | PASS | code=HOLD_NOT_ACTIVE |
| release my hold | 200 | 200 | PASS | status=RELEASED seats=8 |
| release again | 409 | 409 | PASS | code=HOLD_NOT_ACTIVE seats=8 |
| confirm a lapsed hold (before any sweep) | 409 | 409 | PASS | code=HOLD_EXPIRED status still HELD |
| background sweeper expires it | EXPIRED | EXPIRED | PASS | after 21s; seats 4 -> 8 |
| HOLD_EXPIRED logged | HOLD_EXPIRED | HOLD_EXPIRED | PASS |  |
| book a 'sold-out' event with a lapsed hold | 201 | 201 | PASS | inline sweep; old hold=EXPIRED seats=0 |
| seat invariant on both events | t t | t t | PASS |  |
| X-Request-Id on responses | yes | yes | PASS | 1ed6ae87-d368-4dd2-acbd-b6d7f0890520 |
| request id in the access log | yes | yes | PASS |  |
| /ready with Postgres + Redis up | 200 | 200 | PASS |  |
| /ready with Redis paused | 503 | 503 | PASS | code=NOT_READY failed=[ 'redis' ] |
| login still works (limiter fails open) | 200 | 200 | PASS |  |
| /health stays 200 regardless | 200 | 200 | PASS | liveness never checks deps |

**21 passed, 0 failed**

Not verified: graceful shutdown on SIGTERM (Windows does not deliver POSIX signals to the
Node process the same way; verify in the Linux container/CI).
