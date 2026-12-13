# Web app

Next.js 16 (App Router), React 19, Tailwind v4, TanStack Query, in `apps/web`.

## Layout

| Path | What lives there |
|---|---|
| `app/(app)/` | Member screens: events, event detail, my tickets, profile |
| `app/admin/` | Admin dashboard, event form, door check-in scanner |
| `app/welcome`, `proxy.ts` | Phone start screen for signed-out visitors, once per browser session (`kata_welcomed` session cookie); members skip it (`kata_member`) |
| `app/offline`, `public/sw.js` | Offline page and the service worker |
| `components/ui/select.tsx` | Themed dropdown (button + listbox, full keyboard support) |
| `lib/api/` | Fetch client, query hooks, error copy for each API error code |
| `lib/theme*.ts`, `components/theme-toggle.tsx` | Dark mode |

## How it talks to the API

`next.config.ts` rewrites `/api/*` to `API_URL`. The browser only ever sees its own origin,
so the refresh cookie stays first-party and the API needs no CORS. The access token lives
in memory only; on reload the app calls `/api/auth/refresh` to get a new one.

## Dark mode

Tokens keep their names; `html.dark` swaps the primitives in `app/globals.css`, so every
screen follows. The default follows the device. Desktop has a sun/moon button in the header;
phones choose in Profile. A small inline script in `<head>` applies the choice before first
paint, so there is no white flash.

## Installable app (PWA)

`app/manifest.ts` + icons in `public/`. `public/sw.js` caches built assets, serves pages
network-first with the last copy or `/offline` when there is no signal, and never caches
`/api/*`, so seats and tickets are always live. It registers in production builds only.

## Env

| Name | Example | Purpose |
|---|---|---|
| `API_URL` | `https://kata-api.vercel.app` | Where `/api/*` is sent (server side only) |
| `NEXT_PUBLIC_MEDIA_URL` | `https://<bucket>.s3.<region>.amazonaws.com` | Allowed image host |
| `NEXT_PUBLIC_SITE_URL` | `https://kata.vercel.app` | Canonical URL, sitemap, OG tags |
