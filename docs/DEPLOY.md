# Deploying on free plans

```text
[Browser] ──> [Vercel: Next.js] ──/api/* rewrite──> [Render: Express API] ──> [Neon Postgres]
                                                            │
                                                            └──> [Render Key Value (Redis)], [S3 photos]
```

## API on Render

1. New Blueprint, pick this repo. `render.yaml` creates `kata-api` (free web service) and
   `kata-redis` (free Key Value, private network only).
2. Fill the prompted values: `DATABASE_URL` (Neon is free and does not expire, Render's
   free Postgres is deleted after 30 days), `APP_URL` (your Vercel URL), and the `S3_*`
   values if you want photo uploads. `JWT_SECRET` is generated.
3. Migrations run on every boot (pre-deploy commands are paid-only); they are idempotent.

Health check: `GET /health`. Free instances sleep after about 15 minutes idle and take
close to a minute to wake. To keep it awake, point any external cron (cron-job.org,
UptimeRobot) at `https://<service>.onrender.com/health` every 10 minutes.

`TRUST_PROXY_HOPS=2` because requests pass Vercel and then Render's proxy. That makes
`req.ip` the real visitor, which rate limits rely on. Check one request log after the
first deploy; if every request shows the same IP, adjust this value.

## Web on Vercel

1. Import the repo, set **Root Directory** to `apps/web`. Vercel detects pnpm and Turborepo.
2. Env: `API_URL` (the Render URL), `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_MEDIA_URL`.
3. Deploy. The build fails on type errors (no `ignoreBuildErrors`).

## After deploy

- `GET /ready` on the API should say `ready`.
- Register, then promote yourself to admin in SQL:
  `UPDATE users SET role = 'ADMIN' WHERE email = '<you>';`
