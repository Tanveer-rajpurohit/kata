# Deploying on Vercel Hobby (free)

Two Vercel projects from the same repo, plus free managed data stores.

```text
[Browser] ──> [Vercel: web (apps/web)] ──/api/* rewrite──> [Vercel: api (apps/api)] ──> [Neon Postgres]
                                                                   │
                                                                   └──> [Upstash Redis], [S3 photos]
```

## Why Vercel and not Render

A free Render instance sleeps after about 15 minutes idle and takes close to a minute to
wake. A Vercel function has no sleeping server: an idle function starts in about a second
(typical for Node with `pg`, not measured on this app), and warm instances are reused. No
keep-alive cron is needed.

## Data stores

| Need | Free option | Note |
|---|---|---|
| Postgres | Neon | Use the **pooled** connection string (`-pooler` host). Serverless opens many short connections. |
| Redis | Upstash | Needed in production: rate limits kept in memory reset on every function instance. |
| Photos | S3 or Cloudflare R2 | Optional; without it uploads are off. |

Run migrations once from your machine against the Neon URL:
`DATABASE_URL=<neon url> pnpm db:migrate`, and again after pulling new migrations.

## API project

1. New Project, import the repo, **Root Directory** `apps/api`. `apps/api/vercel.json` sends
   every path to `api/index.ts`, which exports the Express app (no `listen`).
2. Env:

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon pooled URL |
| `REDIS_URL` | Upstash `rediss://` URL |
| `JWT_SECRET` | 32+ random bytes |
| `APP_URL` | The web project's URL |
| `CRON_SECRET` | 16+ random characters. Vercel Cron sends it as a bearer token. |
| `TRUST_PROXY_HOPS` | `1`. Check one log line after deploy: if every request shows the same IP, rate limits are shared by everyone and this needs changing. |
| `S3_*` | Optional, see `apps/api/.env.example` |

### Background work

The long-lived server sweeps abandoned holds every 30 s. On Vercel there is no long-lived
process, so `vercel.json` schedules `GET /api/internal/maintenance` once a day (the Hobby
limit). That is enough: confirm checks a hold's expiry itself and every booking expires
lapsed holds on its own event first, so the sweep only tidies up. The route only exists
when `CRON_SECRET` is set, and it answers 401 without it.

### Health

`GET /health` (liveness, never cached) and `GET /ready` (checks Postgres and Redis). Point
any external uptime monitor at `/health` if you want alerts.

## Web project

1. New Project, same repo, **Root Directory** `apps/web`.
2. Env: `API_URL` (the API project's URL), `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_MEDIA_URL`.

## After deploy

- `GET <api>/ready` says `ready`.
- Register, then promote yourself in SQL: `UPDATE users SET role = 'ADMIN' WHERE email = '<you>';`

## When it goes wrong

Each of these happened on the first deploy. All were config, not code.

| Symptom | Cause | Fix |
|---|---|---|
| Logged out after every reload; `POST /api/auth/refresh` answers `403 Cross-origin request refused` | `APP_URL` on the API is not the web origin | set `APP_URL=https://<web domain>` exactly, redeploy the API |
| `/ready` reports `redis` | `REDIS_URL` pasted with quotes or a `REDIS_URL=` prefix, or a `redis://` scheme for Upstash | the bare `rediss://default:<token>@<host>:6379` value |
| Vercel refuses to save `NEXT_PUBLIC_SITE_URL` as a Secret | `NEXT_PUBLIC_*` values are sent to the browser | save it as **Config**; only real secrets are Secret |
| Sitemap and canonical links point at `localhost` | `NEXT_PUBLIC_SITE_URL` missing, or only set for Preview | set it for **Production** |
| A variable change has no effect | env is read at build or boot | redeploy after every env change |
| `/ready` times out on database or Redis | function region far from the data | keep `regions` in both `vercel.json` files next to Neon and Upstash |
| Build fails with `ERR_PNPM_IGNORED_BUILDS` | pnpm 12 blocks unlisted install scripts | add the package under `allowBuilds` in `pnpm-workspace.yaml` |
| Function crashes with `ERR_MODULE_NOT_FOUND` for `@repo/db` | Vercel does not compile workspace TypeScript | the API deploys the esbuild bundle (`pnpm build`), not `src/` |

## Running it as one server instead

`pnpm -C apps/api start` still runs the classic server with the 30 s sweeper, for Docker or
any VM host.
