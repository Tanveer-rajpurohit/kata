# Contributing

How to get Kata running on your machine, how the code is laid out, and how a change goes
from idea to commit. Read the [README](README.md) first for what the product does.

## 1. Prerequisites

| Tool | Version | Check |
|---|---|---|
| Node.js | 22.19 or newer | `node -v` |
| pnpm | 12 (pinned in `package.json`; `corepack enable` picks it up) | `pnpm -v` |
| Docker | with Compose v2 | `docker compose version` |

Use pnpm only. npm and yarn will not respect the workspace or the lockfile.

## 2. First run

```sh
git clone https://github.com/Tanveer-rajpurohit/kata.git
cd kata
pnpm install

# Postgres :5433, Redis :6379, MinIO :9000 (console :9001), and the photo bucket
docker compose up -d

# Env files. The examples already match docker-compose.yml.
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
# In apps/api/.env set JWT_SECRET to 32+ random bytes, for example:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

pnpm db:migrate     # applies packages/db/migrations/*.sql in order
pnpm dev            # API on :4000, web on :3001
```

Open http://localhost:3001 and check http://localhost:4000/ready answers `{"status":"ready"}`.

**Make yourself an admin.** Sign up in the app, then:

```sh
docker exec kata-dev-postgres-1 psql -U postgres -d tickets \
  -c "UPDATE users SET role = 'ADMIN' WHERE email = 'you@example.com'"
```

Log out and in again. The admin area is at http://localhost:3001/admin.

**Password reset mail.** Without SMTP settings the reset link is printed in the API log.

### When something does not start

| Symptom | Cause |
|---|---|
| API exits naming `JWT_SECRET` | set a real secret in `apps/api/.env` |
| `/ready` says `database` | Docker is not up, or port 5433 is taken (`POSTGRES_PORT=5434 docker compose up -d`, then update `DATABASE_URL`) |
| Web loads but every list is empty or errors | `API_URL` in `apps/web/.env.local` does not match `PORT` in `apps/api/.env` |
| Photo upload answers 503 | the S3 variables in `apps/api/.env` are missing |
| `ERR_PNPM_IGNORED_BUILDS` on install | a new native dependency needs an entry under `allowBuilds` in `pnpm-workspace.yaml` |

## 3. Where things live

```text
apps/api        Express 5 API     routes -> controllers -> services -> repositories -> Postgres
apps/web        Next.js 16 app    app/ screens, components/, lib/api client and hooks
packages/db     SQL migrations    numbered, applied in order, never edited after merge
tests/          all tests         unit/, integration/ (real Postgres via Testcontainers),
                                  e2e/ (Playwright, full stack, desktop and Pixel 7)
docs/           design notes      API, architecture, security, deploy, test reports
```

Per-app guides: [apps/api/README.md](apps/api/README.md), [apps/web/README.md](apps/web/README.md).
Rules that must not break (overselling, holds, cancellation window) are explained in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); read the matching section before touching
booking code.

## 4. How we work: test first

Every behaviour change is two commits:

1. **Red.** `test(scope): ...` adds tests that fail for the right reason. Run them and see
   them fail before committing.
2. **Green.** `feat(scope): ...` or `fix(scope): ...` adds the smallest code that makes
   them pass. Refactor in the same commit or a separate `refactor:` one, tests still green.

Where to put a test:

| Changing | Test in | Why |
|---|---|---|
| a pure function (pricing, token, validator) | `tests/unit/` | fast, no I/O |
| an endpoint, SQL, a transaction, a business rule | `tests/integration/basic/` | real Postgres catches what mocks hide |
| anything about auth, input or permissions | `tests/integration/security/` | proves the attack is refused |
| races (two people, one seat) | `tests/integration/concurrency/` | runs requests in parallel |
| a user journey across screens | `tests/e2e/` | browser against the real stack |

Schema changes: add a new numbered file in `packages/db/migrations/`. Never edit one that
is already merged; the next migration fixes it instead. Grant new tables to `app_user`
and turn on RLS, as migration `008` does.

## 5. Before you commit

```sh
pnpm check-types
pnpm lint
pnpm test                 # unit + integration, Docker must be running
pnpm build
```

For UI changes also run the e2e suite. Start the API with limits off, since the suite signs
up many accounts from one IP:

```sh
NODE_ENV=development RATE_LIMITS=off pnpm dev
pnpm test:e2e
```

Look at your change in a browser at phone width (390 px) and desktop width, in light and
dark mode.

## 6. Commits and pull requests

- Conventional commits: `type(scope): imperative summary`, for example
  `fix(booking): refuse a hold after the event started`. Types: `feat`, `fix`, `test`,
  `refactor`, `perf`, `docs`, `chore`, `ci`.
- The body says what changed and why, not how.
- One behaviour per commit; keep the red and green commits separate.
- Never commit `.env` files, keys or real user data. `.env.example` holds placeholders only.
- Update `docs/API.md` when an endpoint changes and `docs/SECURITY.md` when a protection does.
- A pull request describes the change, links the tests that cover it, and includes a
  screenshot for UI work.

## 7. Deploying

Production runs on Vercel (API and web as two projects), Neon Postgres and Upstash Redis.
Steps, env values and the mistakes that already happened once are in
[docs/DEPLOY.md](docs/DEPLOY.md).
