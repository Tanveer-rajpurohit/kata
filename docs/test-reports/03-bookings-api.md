# Bookings API test report (Phases 3 and 4)

Date: 2026-12-12. Scope: book (with Idempotency-Key and per-user rate limit), cancel, my bookings.

## 1. Automated (Vitest + Supertest + Testcontainers)

Whole repo: 258 passed. Still red, all Phase 5: confirm/release ownership cases, and two files waiting on the hold sweeper.

| Suite | Result |
|---|---|
| unit: booking-rules | pass |
| integration: booking, cancel, my-bookings | pass |
| security: booking-ownership (cancel + list), auth-guard, rate-limit (20/min booking) | pass (confirm/release cases wait for Phase 5) |
| concurrency: last-seat-race (50 buyers), idempotency-race, admin-edit-race (add-seats vs 30 bookings) | pass |
| events-admin (delete with bookings, price change keeps old totals) | pass |

## 2. Black-box curl against a live server, including real HTTP races

Script: `tests/api-curl/bookings.sh`.

| # Test | Expected | Got | Result | Detail |
|---|---|---|---|---|
| book 2 tickets | 201 | 201 | PASS | total=300000 status=CONFIRMED seats left=8 |
| book without token | 401 | 401 | PASS |  |
| book tickets=0 | 400 | 400 | PASS |  |
| book tickets=1.5 | 400 | 400 | PASS |  |
| book tickets="2" | 400 | 400 | PASS |  |
| book tickets=null | 400 | 400 | PASS |  |
| over per-user cap (2+3 > 4) | 409 | 409 | PASS | code=TICKET_CAP_EXCEEDED |
| 4 tickets, 3 seats left (cap 10) | 409 NOT_ENOUGH_SEATS | 409 NOT_ENOUGH_SEATS | PASS | seats still 3 |
| unknown event | 404 | 404 | PASS | code=EVENT_NOT_FOUND |
| event already started | 409 | 409 | PASS | code=EVENT_STARTED |
| same Idempotency-Key twice | 201 201 same | 201 201 same | PASS | seats left=7 |
| same key, different body | 422 | 422 | PASS | code=IDEMPOTENCY_KEY_REUSED |
| malformed Idempotency-Key | 400 | 400 | PASS |  |
| my bookings | 200 | 200 | PASS | count=1 first=SHOW-1 canCancel=true |
| other user's list excludes mine | 200 | 200 | PASS | ids=false |
| cancel someone else's booking | 404 | 404 | PASS | code=BOOKING_NOT_FOUND |
| cancel my booking | 200 | 200 | PASS | status=CANCELLED seats left=9 |
| cancel again | 409 | 409 | PASS | code=ALREADY_CANCELLED seats left=9 |
| cancel bad id | 400 | 400 | PASS |  |
| seat invariant after all of the above | t | t | PASS | capacity - seats = sold |
| 50 buyers, 1 seat | 1x201 49x409 | 1x201 49x409 | PASS | seats=0 invariant=t |
| 50 buyers, 10 seats | 10x201 40x409 | 10x201 40x409 | PASS | seats=0 invariant=t |
| 10 parallel cancels of one booking | 1x200 9x409 | 1x200 9x409 | PASS | seats 2 -> 5 (+3 once) |
| 10 parallel requests, one Idempotency-Key | 10x201 | 10x201 | PASS | bookings=1 seats=48 |
| 21 bookings in a minute (1 user) | 429 | 429 | PASS | first 20: 20 201 |
| audit log booking types | BOOKING_CANCELLED,BOOKING_CONFIRMED | BOOKING_CANCELLED,BOOKING_CONFIRMED | PASS |  |

**26 passed, 0 failed**
