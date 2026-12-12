# Auth API test report

Date: 2026-12-12. Scope: register, login, me, refresh, logout, forgot/reset password, Redis rate limits.

## 1. Automated (Vitest + Supertest + Testcontainers Postgres 16 / Redis 7)

Auth-scope files: all green. Remaining red tests belong to the events and bookings slices (routes return 404 until built).

| Suite | Result |
|---|---|
| unit: register-schema, auth-schemas, rate-limiter, config | pass |
| integration/basic: register, register-validation, login, session (refresh/logout), password-reset, health, ready, not-found, schema-constraints | pass |
| integration/security: auth-lockout, rate-limit (login + register), redis-rate-limit-store (real Redis), register-privilege, database-privileges, error-leakage, auth-guard (/me, stale token_version, same 401 message) | pass |
| integration/concurrency: register-race | pass |
| Whole repo | 109 passed, 96 failing (all in catalog/booking, not yet implemented) |

## 2. Black-box curl against a live server (Postgres + Redis containers)

Script: `tests/api-curl/auth.sh`. Mail: SMTP (nodemailer, STARTTLS on 587) when SMTP_HOST is set; SMTP login verified against the configured server. The curl run used the dev log mailer to read the link. Redis is flushed between groups so one group's limits do not bleed into the next.

| # Test | Expected | Got | Result | Detail |
|---|---|---|---|---|
| register: valid | 201 | 201 | PASS | email stored as 'asha@example.com', role=USER, expiresIn=3600 |
| register: refresh cookie flags | yes | yes | PASS | Set-Cookie: refresh_token=<redacted>; Max-Age=604800; Path=/api/auth; Expires=Sat, 19 Dec 2026 04:42:07 GMT; HttpOnly; SameSite=Strict |
| register: duplicate email (other case) | 409 | 409 | PASS | code=EMAIL_TAKEN |
| register: bad email + short password | 400 | 400 | PASS | fields=email,password |
| register: mass-assign role=ADMIN | 400 | 400 | PASS | code=VALIDATION_FAILED |
| register: 25×₹ = 75 bytes > 72 | 400 | 400 | PASS | must be at most 72 bytes |
| register: malformed JSON | 400 | 400 | PASS | msg=Malformed JSON body |
| register: 11 KB body | 413 | 413 | PASS | code=PAYLOAD_TOO_LARGE |
| login: valid (lower-case email) | 200 | 200 | PASS | expiresIn=3600s |
| login: wrong password | 401 | 401 | PASS | code=INVALID_CREDENTIALS |
| login: unknown email, same message | 401 | 401 | PASS | same message: yes |
| me: with access token | 200 | 200 | PASS | user=asha@example.com |
| me: no token | 401 | 401 | PASS | code=UNAUTHENTICATED |
| me: tampered signature | 401 | 401 | PASS |  |
| me: alg=none token | 401 | 401 | PASS |  |
| refresh: rotate with cookie | 200 | 200 | PASS | cookie rotated: yes |
| refresh: no cookie | 401 | 401 | PASS |  |
| refresh: replay rotated token (theft) | 401 | 401 | PASS | family revoked |
| refresh: newest token after replay | 401 | 401 | PASS | killed with family |
| refresh: cross-origin (CSRF) | 403 | 403 | PASS |  |
| logout | 204 | 204 | PASS |  |
| refresh after logout | 401 | 401 | PASS |  |
| forgot: known email | 202 | 202 | PASS |  |
| forgot: unknown email, identical body | 202 | 202 | PASS | same body: yes |
| reset: weak password | 400 | 400 | PASS |  |
| reset: valid token | 200 | 200 | PASS |  |
| reset: token reused | 400 | 400 | PASS | code=INVALID_RESET_TOKEN |
| me: access token issued before reset | 401 | 401 | PASS | token_version bumped |
| refresh: session from before reset | 401 | 401 | PASS |  |
| login: old password | 401 | 401 | PASS |  |
| login: new password | 200 | 200 | PASS |  |
| login: 6 tries/min from one IP | 401 401 401 401 401 429 | 401 401 401 401 401 429 | PASS | Retry-After: 59 |
| register: 6 accounts/hour from one IP | 201 201 201 201 201 429 | 201 201 201 201 201 429 | PASS |  |
| forgot: 4 per email/hour | 202 202 202 429 | 202 202 202 429 | PASS |  |
| login: spoofed X-Forwarded-For ignored | 401 401 401 401 401 429 | 401 401 401 401 401 429 | PASS | TRUST_PROXY_HOPS=0 |
| redis keys hold no raw email/IP | yes | yes | PASS | rl:login:fail:email:106ab2de3ae32f0e429961a20307e3a5 rl:login:fail:email-ip:2af75deceed4baf336483b0a59949e1c rl:login:ip:eff8e7ca506627fe15dda5e0e512fcaa  |
| login: 20 parallel from one IP | 5 allowed / 15 x 429 | 5 allowed / 15 x 429 | PASS | atomic Lua |
| login while Redis is down (fail open) | 200 | 200 | PASS | logged as error |

**38 passed, 0 failed**
