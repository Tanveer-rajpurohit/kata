#!/usr/bin/env bash
# Black-box curl tests for 5-minute holds (Phase 5) and ops hardening (Phase 6).
# Setup it expects (what production looks like):
#   pnpm db:migrate with MIGRATION_DATABASE_URL = owner; API DATABASE_URL = app_user
#   API on :3100, TRUST_PROXY_HOPS=1, Postgres kata-curl-pg, Redis kata-curl-redis
# Usage: bash tests/api-curl/holds-and-ops.sh <scratch-dir>   (takes ~40 s: waits for the 30 s sweeper)
B=http://localhost:3100; S="$1"; H='Content-Type: application/json'
pass=0; fail=0
row() { if [ "$2" = "$3" ]; then r=PASS; pass=$((pass+1)); else r=FAIL; fail=$((fail+1)); fi; echo "| $1 | $2 | $3 | $r | $4 |"; }
req() { curl -s --max-time 10 -o "$S/body" -w '%{http_code}' "$@"; }
json() { node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{const o=JSON.parse(d);console.log(eval("o"+process.argv[1])??"")}catch{console.log("")}})' "$1" < "$S/body"; }
psql() { docker exec kata-curl-pg psql -U postgres -d tickets -tAc "$1"; }
seats() { psql "SELECT seats_available FROM events WHERE id='$1'"; }
status() { psql "SELECT status FROM bookings WHERE id='$1'"; }
P=correct-horse-battery
register() { req -X POST $B/api/auth/register -H "$H" -H "X-Forwarded-For: 10.8.0.$2" -d "{\"name\":\"U\",\"email\":\"$1\",\"password\":\"$P\"}" >/dev/null; json .token; }
event() { psql "INSERT INTO events (event_code,name,venue,category,starts_at,ticket_price_paise,capacity,seats_available,max_tickets_per_user,created_by)
  SELECT '$1','$1','Arena','concert',now() + interval '7 days',100,$2,$2,$3,id FROM users LIMIT 1 RETURNING id" | head -1; }

docker exec kata-curl-redis redis-cli FLUSHALL >/dev/null
ASHA=$(register asha@example.com 1); RAVI=$(register ravi@example.com 2)
A="Authorization: Bearer $ASHA"; R="Authorization: Bearer $RAVI"
E=$(event HOLD-1 10 4)

echo "| # Test | Expected | Got | Result | Detail |"; echo "|---|---|---|---|---|"
row "API connects as app_user" app_user "$(psql "SELECT usename FROM pg_stat_activity WHERE datname='tickets' AND usename='app_user' LIMIT 1")" "least privilege"
c=$(req -X POST $B/api/events/$E/hold -H "$A" -H "$H" -d '{"tickets":2}'); H1=$(json .booking.id); EXP=$(json .booking.expiresAt)
row "hold 2 seats" 201 $c "status=$(json .booking.status) expiresAt=$EXP seats=$(seats $E)"
row "hold expires in 5 min" 300 "$(node -e "console.log(Math.round((new Date('$EXP')-Date.now())/1000/60)*60)")" "seconds, rounded"
c=$(req -X POST $B/api/events/$E/hold -H "$A" -H "$H" -d '{"tickets":1}'); row "second live hold, same event" 409 $c "code=$(json .error.code)"
c=$(req -X POST $B/api/events/$E/book -H "$A" -H "$H" -d '{"tickets":3}'); row "held tickets count toward cap (2+3>4)" 409 $c "code=$(json .error.code)"
c=$(req -X POST $B/api/bookings/$H1/confirm -H "$R"); row "confirm someone else's hold" 404 $c "code=$(json .error.code)"
c=$(req -X POST $B/api/bookings/$H1/confirm -H "$A"); row "confirm my hold" 200 $c "status=$(json .booking.status) expiresAt=$(json .booking.expiresAt) seats=$(seats $E)"
c=$(req -X POST $B/api/bookings/$H1/confirm -H "$A"); row "confirm again" 409 $c "code=$(json .error.code)"
c=$(req -X POST $B/api/events/$E/hold -H "$R" -H "$H" -d '{"tickets":3}'); H2=$(json .booking.id)
c=$(req -X POST $B/api/bookings/$H2/release -H "$R"); row "release my hold" 200 $c "status=$(json .booking.status) seats=$(seats $E)"
c=$(req -X POST $B/api/bookings/$H2/release -H "$R"); row "release again" 409 $c "code=$(json .error.code) seats=$(seats $E)"
# expiry: backdate a hold, confirm is refused immediately, the 30 s background sweeper returns the seats
c=$(req -X POST $B/api/events/$E/hold -H "$R" -H "$H" -d '{"tickets":4}'); H3=$(json .booking.id); before=$(seats $E)
psql "UPDATE bookings SET expires_at = now() - interval '1 second' WHERE id='$H3'" >/dev/null
c=$(req -X POST $B/api/bookings/$H3/confirm -H "$R"); row "confirm a lapsed hold (before any sweep)" 409 $c "code=$(json .error.code) status still $(status $H3)"
for i in $(seq 1 40); do [ "$(status $H3)" = EXPIRED ] && break; sleep 1; done
row "background sweeper expires it" EXPIRED "$(status $H3)" "after ${i}s; seats $before -> $(seats $E)"
row "HOLD_EXPIRED logged" HOLD_EXPIRED "$(psql "SELECT type FROM event_log WHERE entity_id='$H3' ORDER BY id DESC LIMIT 1")" ""
# inline sweep: sold-out event whose only seats are in a lapsed hold
S1=$(event SOLD-1 2 4)
c=$(req -X POST $B/api/events/$S1/hold -H "$A" -H "$H" -d '{"tickets":2}'); H4=$(json .booking.id)
psql "UPDATE bookings SET expires_at = now() - interval '1 second' WHERE id='$H4'" >/dev/null
c=$(req -X POST $B/api/events/$S1/book -H "$R" -H "$H" -d '{"tickets":2}'); row "book a 'sold-out' event with a lapsed hold" 201 $c "inline sweep; old hold=$(status $H4) seats=$(seats $S1)"
row "seat invariant on both events" "t t" "$(for e in $E $S1; do psql "SELECT e.capacity - e.seats_available = coalesce(sum(b.tickets) FILTER (WHERE b.status IN ('HELD','CONFIRMED')),0) FROM events e LEFT JOIN bookings b ON b.event_id=e.id WHERE e.id='$e' GROUP BY e.id"; done | xargs)" ""
# Phase 6
RID=$(curl -s -D - -o /dev/null $B/health | grep -i '^x-request-id' | tr -d '\r' | cut -d' ' -f2)
row "X-Request-Id on responses" yes "$(echo "$RID" | grep -qE '^[0-9a-f-]{36}$' && echo yes || echo no)" "$RID"
row "request id in the access log" yes "$(grep -q "$RID" "$S/api.log" && echo yes || echo no)" ""
c=$(req $B/ready); row "/ready with Postgres + Redis up" 200 $c ""
docker pause kata-curl-redis >/dev/null
c=$(req $B/ready); row "/ready with Redis paused" 503 $c "code=$(json .error.code) failed=$(json .error.details)"
c=$(req -X POST $B/api/auth/login -H "$H" -d "{\"email\":\"asha@example.com\",\"password\":\"$P\"}"); row "login still works (limiter fails open)" 200 $c ""
docker unpause kata-curl-redis >/dev/null
c=$(req $B/health); row "/health stays 200 regardless" 200 $c "liveness never checks deps"
echo; echo "**$pass passed, $fail failed**"
