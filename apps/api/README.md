# API (Express 5 + Postgres + Redis)

The booking backend. Every endpoint, body and error code is listed in
[docs/API.md](../../docs/API.md); security measures and the tests behind them in
[docs/SECURITY.md](../../docs/SECURITY.md); the design (overselling, holds, caching) in
[docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

## Layers

A request flows down one layer at a time and never skips back up:

```text
routes/ ──> middlewares/ ──> controllers/ ──> services/ ──> repositories/ ──> Postgres
 (URL map)   (auth, limits)   (HTTP in/out)    (business      (SQL only)
                                               rules, tx)
```

| Folder | Holds | Rule |
|---|---|---|
| `routes/` | URL + middleware chain per endpoint: auth, event, booking, ticket, health, maintenance | no logic |
| `controllers/` | parse input with a validator, call a service, shape the JSON | no SQL, no business rules |
| `services/` | business rules and transactions (booking, holds, cancellation, check-in) | no `req`/`res` |
| `repositories/` | parameterised SQL per table | no business rules |
| `models/` | TypeScript shapes (`User`, `Event`, `Booking`) | types only |
| `validators/` | strict zod schemas for bodies, queries and params | the only place input is checked |
| `middlewares/` | auth guard, rate limit, request id, error envelope | |
| `lib/` | errors, JWT and refresh tokens, ticket HMAC, S3 client, mailer, logger, clock, rate limiter | no domain logic |
| `config/` | env parsing (`index.ts`), rate-limit numbers | |
| `jobs/` | hold sweeper and stale-row purge | |

Entry points:

| File | Used by | Does |
|---|---|---|
| `app.ts` | everything | builds the Express app from injected dependencies, no network (tests use it directly) |
| `bootstrap.ts` | both entries | reads env, opens the Postgres pool and Redis, builds the app |
| `server.ts` | local and Docker | listens, sweeps expired holds every 30 s, shuts down gracefully |
| `vercel.ts` | Vercel | the same app as one serverless function (pool of 3); sweeping runs from the daily cron instead |

## Scripts

| Command | Does |
|---|---|
| `pnpm dev` | watch mode on `PORT` (reads `.env`) |
| `pnpm start` | run once without watch |
| `pnpm db:migrate` | apply `packages/db/migrations/*.sql` in order |
| `pnpm build` | esbuild bundle to `dist/vercel.mjs` for Vercel |

Tests live in the root `tests/` folder (`pnpm test` from the repo root, Docker needed).

## Environment

Copy `.env.example` to `.env`. Only `DATABASE_URL` and `JWT_SECRET` are required.

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | none | Postgres connection, as the least-privilege `app_user` role |
| `JWT_SECRET` | none | at least 32 bytes; the API refuses to start otherwise |
| `PORT` | `3000` | listen port (not used on Vercel) |
| `APP_URL` | `http://localhost:3001` | the web app's origin: reset links and the refresh `Origin` check. **Must match the live site exactly**, or sessions can't be restored after a reload |
| `REDIS_URL` | unset | shared rate limits; unset keeps them in process memory |
| `RATE_LIMITS` | `on` | `off` only with `NODE_ENV` `development` or `test` (e2e runs) |
| `TRUST_PROXY_HOPS` | `0` | proxies in front of the API whose `X-Forwarded-For` is trusted |
| `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | unset | event photos; unset turns uploads off (503) |
| `S3_ENDPOINT` | derived for AWS | set for MinIO (local) or R2 |
| `S3_PUBLIC_URL` | derived for AWS | a CDN in front of the bucket |
| `CRON_SECRET` | unset | 16+ chars; mounts `GET /api/internal/maintenance` for Vercel Cron |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` | unset | password reset mail; unset logs the link instead |

Deploying: [docs/DEPLOY.md](../../docs/DEPLOY.md).
