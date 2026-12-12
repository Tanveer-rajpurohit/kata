# Events API test report (Phases 1 and 2)

Date: 2026-12-12. Scope: admin create/update/delete/add-seats, list, get, search, audit log types.

## 1. Automated (Vitest + Supertest + Testcontainers)

| Suite | Result |
|---|---|
| unit: event-schemas, escape-like | pass |
| integration: events-read, injection-and-input, event-log-types (enum matches DB CHECK) | pass |
| integration: events-admin | pass except 3 tests that need booking/cancel (Phases 3-4) |
| security: auth-guard | pass except 3 tests for booking routes (Phases 3-4) |

## 2. Black-box curl against a live server

Script: `tests/api-curl/events.sh`.

| # Test | Expected | Got | Result | Detail |
|---|---|---|---|---|
| create (admin) | 201 | 201 | PASS | seats=200 version=1 cap/user=10 |
| create as USER | 403 | 403 | PASS | code=FORBIDDEN |
| create without token | 401 | 401 | PASS |  |
| duplicate code (other case) | 409 | 409 | PASS | code=EVENT_CODE_TAKEN |
| starts in the past | 400 | 400 | PASS | field=startsAt |
| create with seatsAvailable | 400 | 400 | PASS |  |
| unknown category | 400 | 400 | PASS |  |
| update with version 1 | 200 | 200 | PASS | version now 2 |
| update with stale version | 409 | 409 | PASS | code=EVENT_MODIFIED |
| update capacity via PUT | 400 | 400 | PASS |  |
| 2 parallel edits, same version | 200 409 | 200 409 | PASS | optimistic lock |
| add 50 seats | 200 | 200 | PASS | seats=250 capacity=250 |
| add seats as string | 400 | 400 | PASS |  |
| add seats past capacity cap | 400 | 400 | PASS | Capacity would exceed the maximum |
| list (user) | 200 | 200 | PASS | names=Race A; 100% Rock; TechConf |
| list page 2, limit 1 | 200 | 200 | PASS | 100% Rock page=2 |
| limit 500 | 400 | 400 | PASS |  |
| get with bad id | 400 | 400 | PASS |  |
| get unknown id | 404 | 404 | PASS | code=EVENT_NOT_FOUND |
| search q=ROCK | 200 | 200 | PASS | 100% Rock |
| search q=% is literal | 200 | 200 | PASS | matches=1 (only '100% Rock') |
| search SQL injection text | 200 | 200 | PASS | matches=0 |
| search price + category | 200 | 200 | PASS | TechConf |
| search from > to | 400 | 400 | PASS |  |
| delete (no bookings) | 204 | 204 | PASS |  |
| get deleted event | 404 | 404 | PASS | soft-deleted |
| reuse a deleted event's code | 201 | 201 | PASS |  |
| audit log types | EVENT_CREATED,EVENT_DELETED,EVENT_UPDATED,SEATS_ADDED | EVENT_CREATED,EVENT_DELETED,EVENT_UPDATED,SEATS_ADDED | PASS | one row per change |

**28 passed, 0 failed**
