#!/usr/bin/env bash
# Black-box curl tests for booking, cancel and my-bookings against a live API.
# Usage: start the API on :3100 with TRUST_PROXY_HOPS=1 (so 50 test users can
# register from distinct X-Forwarded-For IPs), Postgres in kata-curl-pg and
# Redis in kata-curl-redis, then: bash tests/api-curl/bookings.sh <scratch-dir>
B=http://localhost:3100; S="$1"; H='Content-Type: application/json'
pass=0; fail=0
row() { if [ "$2" = "$3" ]; then r=PASS; pass=$((pass+1)); else r=FAIL; fail=$((fail+1)); fi; echo "| $1 | $2 | $3 | $r | $4 |"; }
req() { curl -s --max-time 10 -o "$S/body" -w '%{http_code}' "$@"; }
json() { node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{const o=JSON.parse(d);console.log(eval("o"+process.argv[1])??"")}catch{console.log("")}})' "$1" < "$S/body"; }
psql() { docker exec kata-curl-pg psql -U postgres -d tickets -tAc "$1"; }
P=correct-horse-battery
register() { req -X POST $B/api/auth/register -H "$H" -H "X-Forwarded-For: 10.9.$(( $2 / 250 )).$(( $2 % 250 + 1 ))" -d "{\"name\":\"U\",\"email\":\"$1\",\"password\":\"$P\"}" >/dev/null; json .token; }
event() { psql "INSERT INTO events (event_code,name,venue,category,starts_at,ticket_price_paise,capacity,seats_available,max_tickets_per_user,created_by)
  SELECT '$1','$1','Arena','concert',now() + interval '$2',$3,$4,$4,$5,id FROM users LIMIT 1 RETURNING id"; }
invariant() { psql "SELECT e.capacity - e.seats_available = coalesce(sum(b.tickets) FILTER (WHERE b.status IN ('HELD','CONFIRMED')),0) FROM events e LEFT JOIN bookings b ON b.event_id=e.id WHERE e.id='$1' GROUP BY e.id"; }
seats() { psql "SELECT seats_available FROM events WHERE id='$1'"; }

psql "TRUNCATE users, events, bookings, event_log, refresh_tokens, idempotency_keys CASCADE" >/dev/null 2>&1
docker exec kata-curl-redis redis-cli FLUSHALL >/dev/null
ASHA=$(register asha@example.com 1); RAVI=$(register ravi@example.com 2)
A="Authorization: Bearer $ASHA"; R="Authorization: Bearer $RAVI"
E1=$(event SHOW-1 '7 days' 150000 10 4 | head -1); SOON=$(event SOON-1 '2 seconds' 100 10 4 | head -1)

echo "| # Test | Expected | Got | Result | Detail |"; echo "|---|---|---|---|---|"
c=$(req -X POST $B/api/events/$E1/book -H "$A" -H "$H" -d '{"tickets":2}'); B1=$(json .booking.id)
row "book 2 tickets" 201 $c "total=$(json .booking.totalPricePaise) status=$(json .booking.status) seats left=$(seats $E1)"
c=$(req -X POST $B/api/events/$E1/book -H "$H" -d '{"tickets":1}'); row "book without token" 401 $c ""
for t in 0 1.5 '"2"' null; do c=$(req -X POST $B/api/events/$E1/book -H "$A" -H "$H" -d "{\"tickets\":$t}"); row "book tickets=$t" 400 $c ""; done
c=$(req -X POST $B/api/events/$E1/book -H "$A" -H "$H" -d '{"tickets":3}'); row "over per-user cap (2+3 > 4)" 409 $c "code=$(json .error.code)"
NS=$(event FEW-1 '7 days' 100 3 10 | head -1)
c=$(req -X POST $B/api/events/$NS/book -H "$R" -H "$H" -d '{"tickets":4}'); row "4 tickets, 3 seats left (cap 10)" "409 NOT_ENOUGH_SEATS" "$c $(json .error.code)" "seats still $(seats $NS)"
c=$(req -X POST $B/api/events/00000000-0000-4000-8000-000000000000/book -H "$A" -H "$H" -d '{"tickets":1}'); row "unknown event" 404 $c "code=$(json .error.code)"
sleep 3; c=$(req -X POST $B/api/events/$SOON/book -H "$A" -H "$H" -d '{"tickets":1}'); row "event already started" 409 $c "code=$(json .error.code)"
# idempotency
c1=$(req -X POST $B/api/events/$E1/book -H "$R" -H "$H" -H "Idempotency-Key: retry-0001" -d '{"tickets":1}'); I1=$(json .booking.id)
c2=$(req -X POST $B/api/events/$E1/book -H "$R" -H "$H" -H "Idempotency-Key: retry-0001" -d '{"tickets":1}'); I2=$(json .booking.id)
row "same Idempotency-Key twice" "201 201 same" "$c1 $c2 $([ "$I1" = "$I2" ] && echo same || echo different)" "seats left=$(seats $E1)"
c=$(req -X POST $B/api/events/$E1/book -H "$R" -H "$H" -H "Idempotency-Key: retry-0001" -d '{"tickets":2}'); row "same key, different body" 422 $c "code=$(json .error.code)"
c=$(req -X POST $B/api/events/$E1/book -H "$R" -H "$H" -H "Idempotency-Key: bad key!" -d '{"tickets":1}'); row "malformed Idempotency-Key" 400 $c ""
# my bookings + cancel
c=$(req $B/api/bookings/me -H "$A"); row "my bookings" 200 $c "count=$(json .items.length) first=$(json .items[0].event.name) canCancel=$(json .items[0].canCancel)"
c=$(req $B/api/bookings/me -H "$R"); row "other user's list excludes mine" 200 $c "ids=$(json '.items.map(b=>b.id).includes("'$B1'")')"
c=$(req -X POST $B/api/bookings/$B1/cancel -H "$R"); row "cancel someone else's booking" 404 $c "code=$(json .error.code)"
c=$(req -X POST $B/api/bookings/$B1/cancel -H "$A"); row "cancel my booking" 200 $c "status=$(json .booking.status) seats left=$(seats $E1)"
c=$(req -X POST $B/api/bookings/$B1/cancel -H "$A"); row "cancel again" 409 $c "code=$(json .error.code) seats left=$(seats $E1)"
c=$(req -X POST $B/api/bookings/not-a-uuid/cancel -H "$A"); row "cancel bad id" 400 $c ""
row "seat invariant after all of the above" t "$(invariant $E1)" "capacity - seats = sold"

# concurrency: 50 users race for 1 seat, then 50 for 10 seats
for i in $(seq 1 50); do register "racer$i@example.com" $((i+10)) > "$S/tok.$i"; done
race() {  # event-id -> status counts
  for i in $(seq 1 50); do echo "$i"; done | xargs -P 50 -I{} sh -c "curl -s -o /dev/null -w '%{http_code}\n' -X POST $B/api/events/$1/book -H 'Content-Type: application/json' -H \"Authorization: Bearer \$(cat $S/tok.{})\" -d '{\"tickets\":1}'" | tr -d '\r' | sort | uniq -c | awk '{printf "%sx%s ", $1, $2}' | xargs
}
L1=$(event LAST-1 '7 days' 100 1 4 | head -1)
row "50 buyers, 1 seat" "1x201 49x409" "$(race $L1)" "seats=$(seats $L1) invariant=$(invariant $L1)"
L10=$(event LAST-10 '7 days' 100 10 4 | head -1)
row "50 buyers, 10 seats" "10x201 40x409" "$(race $L10)" "seats=$(seats $L10) invariant=$(invariant $L10)"
# 10 parallel cancels of one booking: seats come back once
c=$(req -X POST $B/api/events/$L10/book -H "Authorization: Bearer $(cat $S/tok.1)" -H "$H" -d '{"tickets":1}')
psql "UPDATE events SET seats_available = seats_available + 5, capacity = capacity + 5 WHERE id='$L10'" >/dev/null
c=$(req -X POST $B/api/events/$L10/book -H "Authorization: Bearer $(cat $S/tok.1)" -H "$H" -d '{"tickets":3}'); CB=$(json .booking.id); before=$(seats $L10)
out=$(for i in $(seq 1 10); do echo $i; done | xargs -P 10 -I{} curl -s -o /dev/null -w '%{http_code}\n' -X POST $B/api/bookings/$CB/cancel -H "Authorization: Bearer $(cat $S/tok.1)" | tr -d '\r' | sort | uniq -c | awk '{printf "%sx%s ", $1, $2}' | xargs)
row "10 parallel cancels of one booking" "1x200 9x409" "$out" "seats $before -> $(seats $L10) (+3 once)"
# 10 identical idempotent requests at once
L50=$(event IDEM-1 '7 days' 100 50 10 | head -1)
out=$(for i in $(seq 1 10); do echo $i; done | xargs -P 10 -I{} curl -s -o /dev/null -w '%{http_code}\n' -X POST $B/api/events/$L50/book -H "$R" -H "$H" -H "Idempotency-Key: double-click-01" -d '{"tickets":2}' | tr -d '\r' | sort | uniq -c | awk '{printf "%sx%s ", $1, $2}' | xargs)
row "10 parallel requests, one Idempotency-Key" "10x201" "$out" "bookings=$(psql "SELECT count(*) FROM bookings WHERE event_id='$L50'") seats=$(seats $L50)"
# rate limit 20/min per user
L=$(event RL-1 '7 days' 100 1000 50 | head -1); docker exec kata-curl-redis redis-cli FLUSHALL >/dev/null
codes=$(for i in $(seq 1 21); do curl -s -o /dev/null -w '%{http_code} ' -X POST $B/api/events/$L/book -H "Authorization: Bearer $(cat $S/tok.2)" -H "$H" -d '{"tickets":1}'; done)
row "21 bookings in a minute (1 user)" 429 "$(echo $codes | awk '{print $NF}')" "first 20: $(echo $codes | tr ' ' '\n' | head -20 | sort | uniq -c | xargs)"
row "audit log booking types" "BOOKING_CANCELLED,BOOKING_CONFIRMED" "$(psql "SELECT string_agg(DISTINCT type, ',' ORDER BY type) FROM event_log WHERE entity_type='booking'")" ""
echo; echo "**$pass passed, $fail failed**"
