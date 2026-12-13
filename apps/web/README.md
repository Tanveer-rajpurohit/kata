# Web (Next.js 16)

The member site and the admin area: browse and book events, hold seats, show QR tickets,
run events and scan tickets at the door. Full notes in [docs/FRONTEND.md](../../docs/FRONTEND.md).

## Run

From the repo root, with the API running (see the [root README](../../README.md)):

```sh
pnpm exec turbo run dev --filter=web...
```

The app runs on http://localhost:3001 and forwards `/api/*` to `API_URL`, so the browser
only ever talks to its own origin.

## Map

| Path | Holds |
|---|---|
| `app/(app)/` | public and member screens: home, events, event detail, bookings, profile |
| `app/admin/` | dashboard, event form, door scanner, entry log per event |
| `app/login`, `register`, `forgot-password`, `reset-password` | auth screens |
| `app/welcome`, `proxy.ts` | phone start screen for signed-out visitors |
| `app/sitemap.ts`, `robots.ts`, `opengraph-image.tsx`, `public/llms.txt` | SEO and answer-engine files |
| `components/` | screens split by area (`events/`, `bookings/`, `tickets/`, `admin/`, `auth/`) and shared `ui/` |
| `lib/api/` | fetch client (token refresh, session restore), services, TanStack Query hooks, error copy per API code |
| `lib/stores/session-store.ts` | the signed-in user and access token, in memory only |

## Environment

| Variable | Example | Purpose |
|---|---|---|
| `API_URL` | `http://localhost:4000` | where `/api/*` is forwarded (server side only) |
| `NEXT_PUBLIC_SITE_URL` | `https://kata-bay.vercel.app` | canonical links, sitemap, Open Graph. A plain config value, not a secret |
| `NEXT_PUBLIC_MEDIA_URL` | `https://<bucket>.s3.<region>.amazonaws.com` | allowed host for event photos |

## Checks

```sh
pnpm exec tsc --noEmit
pnpm lint
pnpm build
```

End-to-end tests (Playwright, desktop and Pixel 7) run from the repo root: `pnpm test:e2e`.
