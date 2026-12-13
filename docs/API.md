# API reference

Express 5 API in `apps/api`. Every path below is what the browser calls through the web
app (`/api/*` is rewritten to the API), so it is same-origin and needs no CORS.

## Conventions

- **Auth:** `Authorization: Bearer <access token>` (1 hour JWT). The refresh token is an
  httpOnly, `SameSite=Strict` cookie scoped to `/api/auth`, 7 days, rotated on every refresh.
  Refresh and logout refuse a request whose `Origin` is not `APP_URL`.
- **Money:** whole paise (`ticketPricePaise: 149900` is ₹1,499).
- **Times:** ISO 8601 with an offset.
- **Pages:** `?page=1&limit=20`, max `limit` 50. Responses are `{ items, page, limit }`.
- **Errors:** always `{ "error": { "code": "SEATS_UNAVAILABLE", "message": "...", "details"?: ... } }`.
  The web app maps `code` to plain-language copy (`apps/web/lib/api/messages.ts`).
- **Rate limits:** `429 RATE_LIMITED` with `Retry-After`. Values live in `apps/api/src/config/rate-limits.ts`
  (for example login 5/min per IP, booking 20/min per user). Stored in Redis, or in memory without it.

## Health

| Method | Path | Auth | Returns |
|---|---|---|---|
| GET | `/health` | none | `200 {status:"ok"}`. Liveness only, no DB call, `Cache-Control: no-store`. Point uptime monitors here. |
| GET | `/api/internal/maintenance` | `Bearer $CRON_SECRET` | Expires lapsed holds, purges old tokens. Only mounted when `CRON_SECRET` is set; called by Vercel Cron. |
| GET | `/ready` | none | `200 {status:"ready"}`, or `503` naming the failed checks (`database`, `redis`). |

## Auth

| Method | Path | Body | Success |
|---|---|---|---|
| POST | `/api/auth/register` | `{name, email, password}` | `201 {user, token}` + refresh cookie |
| POST | `/api/auth/login` | `{email, password}` | `200 {user, token}` + refresh cookie |
| POST | `/api/auth/refresh` | none (cookie, same-origin check) | `200 {user, token}`, cookie rotated |
| POST | `/api/auth/logout` | none | `204` |
| POST | `/api/auth/forgot-password` | `{email}` | `202`, same reply whether or not the account exists |
| POST | `/api/auth/reset-password` | `{token, password}` | `200` |
| GET | `/api/auth/me` | bearer | `200 {user}` |

## Events

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/events` | none for page 1, member after | Upcoming events, soonest first |
| GET | `/api/events/search` | member | `q, venue, category, from, to, minPrice, maxPrice` + paging |
| GET | `/api/events/:id` | member | One event |
| POST | `/api/events` | admin | `{eventCode, name, venue, category, startsAt, ticketPricePaise, capacity, maxTicketsPerUser?}` → `201` |
| PUT | `/api/events/:id` | admin | Any event field + `version` (optimistic lock, `409 EVENT_MODIFIED` if stale) |
| DELETE | `/api/events/:id` | admin | `204`; `409` if anyone holds tickets |
| POST | `/api/events/:id/add-seats` | admin | `{seats}` |
| PUT | `/api/events/:id/image` | admin | Raw JPEG/PNG/WebP body, max 5 MB, stored in S3 |

Categories: `concert`, `conference`, `sports`, `theatre`.

## Bookings

| Method | Path | Notes |
|---|---|---|
| POST | `/api/events/:id/book` | `{tickets}`, needs `Idempotency-Key` header (8–128 chars). Confirms now. A retry with the same key replays the first answer. |
| POST | `/api/events/:id/hold` | Same body and header. Holds seats for 5 minutes. |
| POST | `/api/bookings/:id/confirm` | Turns an active hold into a booking (`409 HOLD_EXPIRED` after 5 min). |
| POST | `/api/bookings/:id/release` | Gives held seats back. |
| POST | `/api/bookings/:id/cancel` | Allowed until 5 hours before the start, and never after the ticket was scanned. |
| GET | `/api/bookings/me` | The member's bookings with event details, paged. |

## Tickets and check-in

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/bookings/:id/ticket` | owner | `{code}`: `KATA1.<bookingId>.<mac>`, an HMAC-SHA256 (16 bytes, base64url) over the booking id. Shown as a QR. |
| POST | `/api/events/:id/check-in` | admin | `{code}`: the QR text or the 8-character Ref printed under it. The first scan admits (`isFirstScan: true`); a later scan of the same ticket still answers `200` but with `isFirstScan: false` and the scan count, so staff see it is a re-entry. Cancelled, held or other-event tickets get `409` with the reason. |
| GET | `/api/events/:id/check-ins` | admin | Door log: `{items: [{ref, holderName, tickets, checkedInAt}], admittedPeople}`, newest first, up to 500. |

The MAC is checked with `timingSafeEqual`, so a forged or edited code is rejected without
a database lookup. A typed Ref is only looked up inside the event being scanned.
