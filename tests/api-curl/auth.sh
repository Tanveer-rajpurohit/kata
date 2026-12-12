#!/usr/bin/env bash
# Black-box curl tests against a live API (Postgres + Redis). Prints a markdown table.
# Usage: start the API on :3100 with REDIS_URL pointing at a container named
# kata-curl-redis, then: bash tests/api-curl/auth.sh <scratch-dir>
# (the dev mailer writes reset links to <scratch-dir>/api.log).
B=http://localhost:3100
S="$1"; LOG="$S/api.log"; J="$S/jar"; rm -f "$S"/jar*
P=correct-horse-battery
pass=0; fail=0
row() { # name expected actual note
  if [ "$2" = "$3" ]; then r=PASS; pass=$((pass+1)); else r=FAIL; fail=$((fail+1)); fi
  echo "| $1 | $2 | $3 | $r | $4 |"
}
flush() { docker exec kata-curl-redis redis-cli FLUSHALL >/dev/null; }
req() { curl -s --max-time 5 -o "$S/body" -w '%{http_code}' "$@"; }
body() { cat "$S/body"; }
json() { node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{const o=JSON.parse(d);console.log(eval("o"+process.argv[1])??"")}catch{console.log("")}})' "$1" < "$S/body"; }
H='Content-Type: application/json'

echo "| # Test | Expected | Got | Result | Detail |"; echo "|---|---|---|---|---|"
flush
# --- register
c=$(req -c $J.a -X POST $B/api/auth/register -H "$H" -d "{\"name\":\"Asha\",\"email\":\"Asha@Example.com\",\"password\":\"$P\"}")
TOKEN=$(json .token); EMAIL=$(json .user.email)
row "register: valid" 201 $c "email stored as '$EMAIL', role=$(json .user.role), expiresIn=$(json .expiresIn)"
SC=$(curl -s -D - -o /dev/null -X POST $B/api/auth/register -H "$H" -d "{\"name\":\"B\",\"email\":\"cookie@example.com\",\"password\":\"$P\"}" | grep -i '^set-cookie' | tr -d '\r')
row "register: refresh cookie flags" yes $(echo "$SC" | grep -qi 'HttpOnly' && echo "$SC" | grep -qi 'SameSite=Strict' && echo "$SC" | grep -qi 'Path=/api/auth' && echo yes || echo no) "$(echo "$SC" | sed 's/refresh_token=[^;]*/refresh_token=<redacted>/')"
c=$(req -X POST $B/api/auth/register -H "$H" -d "{\"name\":\"A\",\"email\":\"ASHA@example.com\",\"password\":\"$P\"}"); row "register: duplicate email (other case)" 409 $c "code=$(json .error.code)"
c=$(req -X POST $B/api/auth/register -H "$H" -d '{"name":"A","email":"nope","password":"short"}'); row "register: bad email + short password" 400 $c "fields=$(json '.error.details.map(d=>d.field).join()')"
c=$(req -X POST $B/api/auth/register -H "$H" -d "{\"name\":\"M\",\"email\":\"m@example.com\",\"password\":\"$P\",\"role\":\"ADMIN\"}"); row "register: mass-assign role=ADMIN" 400 $c "code=$(json .error.code)"
{ printf '{"name":"M","email":"m2@example.com","password":"'; for i in $(seq 25); do printf '\xe2\x82\xb9'; done; printf '"}'; } > "$S/rupee.json"
c=$(req -X POST $B/api/auth/register -H "$H" --data-binary @"$S/rupee.json"); row "register: 25×₹ = 75 bytes > 72" 400 $c "$(json '.error.details[0].message')"
c=$(req -X POST $B/api/auth/register -H "$H" -d '{"email": '); row "register: malformed JSON" 400 $c "msg=$(json .error.message)"
c=$(req -X POST $B/api/auth/register -H "$H" -d "{\"name\":\"$(head -c 11000 /dev/zero | tr '\0' x)\"}"); row "register: 11 KB body" 413 $c "code=$(json .error.code)"

# --- login / me
flush
c=$(req -c $J.b -X POST $B/api/auth/login -H "$H" -d "{\"email\":\"asha@example.com\",\"password\":\"$P\"}"); ACCESS=$(json .token)
row "login: valid (lower-case email)" 200 $c "expiresIn=$(json .expiresIn)s"
c=$(req -X POST $B/api/auth/login -H "$H" -d '{"email":"asha@example.com","password":"wrong-password-1"}'); M1=$(json .error.message)
row "login: wrong password" 401 $c "code=$(json .error.code)"
c=$(req -X POST $B/api/auth/login -H "$H" -d '{"email":"ghost@example.com","password":"wrong-password-1"}'); M2=$(json .error.message)
row "login: unknown email, same message" 401 $c "same message: $([ "$M1" = "$M2" ] && echo yes || echo NO)"
c=$(req $B/api/auth/me -H "Authorization: Bearer $ACCESS"); row "me: with access token" 200 $c "user=$(json .user.email)"
c=$(req $B/api/auth/me); row "me: no token" 401 $c "code=$(json .error.code)"
c=$(req $B/api/auth/me -H "Authorization: Bearer ${ACCESS}x"); row "me: tampered signature" 401 $c ""
NONE="$(printf '{"alg":"none"}' | base64 | tr '+/' '-_' | tr -d '=').$(printf '{"sub":"x","tv":0}' | base64 | tr '+/' '-_' | tr -d '=')."
c=$(req $B/api/auth/me -H "Authorization: Bearer $NONE"); row "me: alg=none token" 401 $c ""

# --- refresh rotation
flush
OLD=$(grep refresh_token $J.b | awk '{print $7}')
c=$(req -b $J.b -c $J.b -X POST $B/api/auth/refresh); NEW=$(grep refresh_token $J.b | awk '{print $7}')
row "refresh: rotate with cookie" 200 $c "cookie rotated: $([ "$OLD" != "$NEW" ] && echo yes || echo NO)"
c=$(req -X POST $B/api/auth/refresh); row "refresh: no cookie" 401 $c ""
c=$(req -X POST $B/api/auth/refresh -H "Cookie: refresh_token=$OLD"); row "refresh: replay rotated token (theft)" 401 $c "family revoked"
c=$(req -X POST $B/api/auth/refresh -H "Cookie: refresh_token=$NEW"); row "refresh: newest token after replay" 401 $c "killed with family"
c=$(req -X POST $B/api/auth/refresh -H "Origin: https://evil.example" -b $J.a); row "refresh: cross-origin (CSRF)" 403 $c ""
# logout
req -c $J.c -X POST $B/api/auth/login -H "$H" -d "{\"email\":\"asha@example.com\",\"password\":\"$P\"}" >/dev/null
c=$(req -b $J.c -X POST $B/api/auth/logout); row "logout" 204 $c ""
c=$(req -b $J.c -X POST $B/api/auth/refresh); row "refresh after logout" 401 $c ""

# --- forgot / reset
flush
c=$(req -c $J.d -X POST $B/api/auth/login -H "$H" -d "{\"email\":\"asha@example.com\",\"password\":\"$P\"}"); OLDACCESS=$(json .token)
c=$(req -X POST $B/api/auth/forgot-password -H "$H" -d '{"email":"asha@example.com"}'); K=$(body)
row "forgot: known email" 202 $c ""
c=$(req -X POST $B/api/auth/forgot-password -H "$H" -d '{"email":"ghost@example.com"}'); U=$(body)
row "forgot: unknown email, identical body" 202 $c "same body: $([ "$K" = "$U" ] && echo yes || echo NO)"
sleep 1; RT=$(grep -o 'token=[A-Za-z0-9_-]\{43\}' "$LOG" | tail -1 | cut -d= -f2)
c=$(req -X POST $B/api/auth/reset-password -H "$H" -d "{\"token\":\"$RT\",\"password\":\"short\"}"); row "reset: weak password" 400 $c ""
c=$(req -X POST $B/api/auth/reset-password -H "$H" -d "{\"token\":\"$RT\",\"password\":\"brand-new-passphrase\"}"); row "reset: valid token" 200 $c ""
c=$(req -X POST $B/api/auth/reset-password -H "$H" -d "{\"token\":\"$RT\",\"password\":\"another-passphrase\"}"); row "reset: token reused" 400 $c "code=$(json .error.code)"
c=$(req $B/api/auth/me -H "Authorization: Bearer $OLDACCESS"); row "me: access token issued before reset" 401 $c "token_version bumped"
c=$(req -b $J.d -X POST $B/api/auth/refresh); row "refresh: session from before reset" 401 $c ""
c=$(req -X POST $B/api/auth/login -H "$H" -d "{\"email\":\"asha@example.com\",\"password\":\"$P\"}"); row "login: old password" 401 $c ""
c=$(req -X POST $B/api/auth/login -H "$H" -d '{"email":"asha@example.com","password":"brand-new-passphrase"}'); row "login: new password" 200 $c ""

# --- rate limits (Redis)
flush; codes=""
for i in 1 2 3 4 5 6; do codes="$codes $(req -X POST $B/api/auth/login -H "$H" -d '{"email":"x@example.com","password":"wrong-password-1"}')"; done
RA=$(curl -s -D - -o /dev/null -X POST $B/api/auth/login -H "$H" -d '{"email":"x@example.com","password":"y"}' | grep -i retry-after | tr -d '\r')
row "login: 6 tries/min from one IP" "401 401 401 401 401 429" "$(echo $codes)" "$RA"
flush; codes=""
for i in 1 2 3 4 5 6; do codes="$codes $(req -X POST $B/api/auth/register -H "$H" -d "{\"name\":\"R\",\"email\":\"rl$i-$RANDOM@example.com\",\"password\":\"$P\"}")"; done
row "register: 6 accounts/hour from one IP" "201 201 201 201 201 429" "$(echo $codes)" ""
flush; codes=""
for i in 1 2 3 4; do codes="$codes $(req -X POST $B/api/auth/forgot-password -H "$H" -d '{"email":"asha@example.com"}')"; done
row "forgot: 4 per email/hour" "202 202 202 429" "$(echo $codes)" ""
flush; codes=""
for i in 1 2 3 4 5 6; do codes="$codes $(req -X POST $B/api/auth/login -H "$H" -H "X-Forwarded-For: 10.0.0.$i" -d '{"email":"x@example.com","password":"wrong-password-1"}')"; done
row "login: spoofed X-Forwarded-For ignored" "401 401 401 401 401 429" "$(echo $codes)" "TRUST_PROXY_HOPS=0"
KEYS=$(docker exec kata-curl-redis redis-cli --scan --pattern 'rl:*' | head -3 | tr '\n' ' ')
row "redis keys hold no raw email/IP" yes $(echo "$KEYS" | grep -q '@\|10\.0' && echo no || echo yes) "$KEYS"
# burst: 20 parallel logins, limiter must allow exactly 5
flush
seq 20 | xargs -P 20 -I{} curl -s -o /dev/null -w '%{http_code}\n' -X POST $B/api/auth/login -H "$H" -d '{"email":"x@example.com","password":"wrong-password-1"}' > "$S/burst"
row "login: 20 parallel from one IP" "5 allowed / 15 x 429" "$(grep -vc 429 "$S/burst") allowed / $(grep -c 429 "$S/burst") x 429" "atomic Lua"
# Redis down: fail open
docker pause kata-curl-redis >/dev/null
c=$(req -X POST $B/api/auth/login -H "$H" -d '{"email":"asha@example.com","password":"brand-new-passphrase"}'); row "login while Redis is down (fail open)" 200 $c "logged as error"
docker unpause kata-curl-redis >/dev/null
echo; echo "**$pass passed, $fail failed**"
