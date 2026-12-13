# Security

What protects Kata, where it lives in the code, and which test proves it. Tests under
`tests/integration/security/` run against a real Postgres (Testcontainers).

## Accounts and sessions

| Measure | Where | Proven by |
|---|---|---|
| Passwords hashed with bcrypt, cost 12 (about 250 ms per hash) | `apps/api/src/services/auth.service.ts` | `tests/unit/identity` |
| Same answer and same time for an unknown email and a wrong password (a dummy hash is compared when the email does not exist) | `auth.service.ts` | `auth-lockout.test.ts` |
| Access token: HS256 JWT, 1 hour, secret of at least 32 bytes (the API refuses to start otherwise) | `lib/tokens.ts`, `config/index.ts` | `tests/unit/config.test.ts` |
| Access token kept in memory only, never in localStorage, so injected script cannot read a stored copy | `apps/web/lib/stores/session-store.ts` | |
| Refresh token: random, stored hashed, rotated on every use, 7 days. HttpOnly, `SameSite=Strict`, path `/api/auth` | `controllers/auth.controller.ts`, migration `009` | `least-privilege-flow.test.ts` |
| Refresh and logout also check `Origin` against `APP_URL` (CSRF defence on top of SameSite) | `routes/auth.routes.ts` | |
| Admin routes re-read the role from the database, so a demoted admin loses access at once | `middlewares/auth.middleware.ts` | `auth-guard.test.ts`, `register-privilege.test.ts` |
| Sign-up can never create an admin | `validators/auth.validator.ts` (strict schema) | `register-privilege.test.ts` |
| Password reset: single-use token, stored hashed, short expiry; the reply never says whether the email exists | `auth.service.ts` | `tests/integration/basic` |

## Abuse

| Measure | Where |
|---|---|
| Rate limits per IP and per account: login 5/min per IP plus failure lockouts, sign-up, refresh, password reset, booking 20/min per user. Stored in Redis so every instance shares them; `429` with `Retry-After` | `config/rate-limits.ts`, `lib/rate-limit/` (`rate-limit.test.ts`, `redis-rate-limit-store.test.ts`) |
| Limits cannot be switched off in production: `RATE_LIMITS=off` is refused unless `NODE_ENV` is explicitly `development` or `test` | `config/index.ts` (`config.test.ts`) |
| Idempotency keys on booking: a double tap or a network retry never books twice | `services/booking.service.ts`, migration `005` |

## Input and output

| Measure | Where | Proven by |
|---|---|---|
| Every request body, query and path parameter validated with strict zod schemas; unknown fields rejected; page size capped at 50; bodies capped at 10 KB | `validators/`, `app.ts` | `injection-and-input.test.ts` |
| SQL only through parameterised queries | `repositories/` | `injection-and-input.test.ts` |
| Errors never carry SQL, stack traces or driver messages; details are logged with a request id | `middlewares/error.middleware.ts` | `error-leakage.test.ts` |
| Members can only see and change their own bookings (404, not 403, so ids cannot be probed) | `repositories/booking.repository.ts` | `booking-ownership.test.ts` |
| Security headers (helmet on the API; `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` on the web) | `app.ts`, `apps/web/next.config.ts` | |
| Open-redirect guard on the post-login `next` parameter | `apps/web/components/auth/auth-forms.tsx` | e2e |

## Database

| Measure | Where | Proven by |
|---|---|---|
| The app connects as `app_user` with only the grants it needs (no DDL, no DELETE on most tables); migrations run as a separate role | migration `008` | `database-privileges.test.ts` |
| Row-level security switched on for every table | migration `008` | `database-privileges.test.ts` |
| Overselling is impossible: seats are taken by one conditional `UPDATE ... WHERE seats_available >= n`, backed by `CHECK (seats_available >= 0)` | `repositories/event.repository.ts`, migration `003` | `tests/integration/concurrency` |

## Tickets

| Measure | Where | Proven by |
|---|---|---|
| QR payload `KATA1.<bookingId>.<mac>`: HMAC-SHA256 over the booking id with a domain-separation prefix, truncated to 16 bytes, compared with `timingSafeEqual`. A forged or edited code is refused before any database lookup | `lib/ticket-code.ts` | `tests/unit`, `check-in.test.ts` |
| The 8-character Ref typed at the door is only looked up inside the event being scanned, and only when exactly one booking matches | `repositories/ticket.repository.ts` | `check-in.test.ts` |
| The maintenance cron route exists only when `CRON_SECRET` is set; the bearer token is compared in constant time | `routes/maintenance.routes.ts` | `maintenance.test.ts` |

## Secrets and supply chain

- No secret in the repo: `.env` files are git-ignored; `.env.example` files hold placeholders only.
- pnpm 12 runs dependency install scripts only for packages listed in `pnpm-workspace.yaml` (`allowBuilds`).
- `pnpm audit`: the remaining advisories are in dev and build tooling, not in code that ships.
