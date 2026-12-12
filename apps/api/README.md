# API (Express + Postgres)

A request flows down one layer at a time and never skips back up:

```text
routes/ ──> middlewares/ ──> controllers/ ──> services/ ──> repositories/ ──> Postgres
 (URL map)   (auth, limits)   (HTTP in/out)    (business      (SQL only)
                                               rules, tx)
```

| Folder | Holds | Rule |
|---|---|---|
| `routes/` | `auth.routes.ts`: URL + middleware chain per endpoint | no logic |
| `controllers/` | parse body with a validator, call a service, shape the JSON | no SQL, no business rules |
| `services/` | business rules and transactions (`auth.service.ts`) | no `req`/`res` |
| `repositories/` | parameterised SQL per table | no business rules |
| `models/` | TypeScript shapes (`User`, `Role`) | types only |
| `validators/` | zod schemas for request bodies | the only place input is checked |
| `middlewares/` | auth guard, IP rate limit, error envelope | |
| `lib/` | shared infrastructure: errors, JWT/tokens, mailer, logger, clock, rate limiter | no domain logic |
| `config/` | env parsing (`index.ts`), rate-limit rules | |
| `jobs/` | background work (hold sweeper) | |

`app.ts` wires everything (testable, no network). `server.ts` reads env, connects Postgres/Redis/SMTP and listens.

Setup: copy `.env.example` to `.env`, then `pnpm dev`.
