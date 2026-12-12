#!/usr/bin/env bash
# Black-box curl tests for events (admin CRUD, list, search) against a live API.
# Usage: start the API on :3100 with Postgres in a container named kata-curl-pg,
# then: bash tests/api-curl/events.sh <scratch-dir>
B=http://localhost:3100; S="$1"; H='Content-Type: application/json'
pass=0; fail=0
row() { if [ "$2" = "$3" ]; then r=PASS; pass=$((pass+1)); else r=FAIL; fail=$((fail+1)); fi; echo "| $1 | $2 | $3 | $r | $4 |"; }
req() { curl -s --max-time 5 -o "$S/body" -w '%{http_code}' "$@"; }
json() { node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{const o=JSON.parse(d);console.log(eval("o"+process.argv[1])??"")}catch{console.log("")}})' "$1" < "$S/body"; }
psql() { docker exec kata-curl-pg psql -U postgres -d tickets -tAc "$1"; }
day() { node -e "console.log(new Date(Date.now()+$1*86400000).toISOString())"; }
P=correct-horse-battery

psql "TRUNCATE users, events, bookings, event_log, refresh_tokens CASCADE" >/dev/null
docker exec kata-curl-redis redis-cli FLUSHALL >/dev/null
req -X POST $B/api/auth/register -H "$H" -d "{\"name\":\"Admin\",\"email\":\"admin@example.com\",\"password\":\"$P\"}" >/dev/null
req -X POST $B/api/auth/register -H "$H" -d "{\"name\":\"User\",\"email\":\"user@example.com\",\"password\":\"$P\"}" >/dev/null; USER=$(json .token)
psql "UPDATE users SET role='ADMIN' WHERE email='admin@example.com'" >/dev/null
req -X POST $B/api/auth/login -H "$H" -d "{\"email\":\"admin@example.com\",\"password\":\"$P\"}" >/dev/null; ADMIN=$(json .token)
A="Authorization: Bearer $ADMIN"; U="Authorization: Bearer $USER"
ev() { echo "{\"eventCode\":\"$1\",\"name\":\"$2\",\"venue\":\"$3\",\"category\":\"$4\",\"startsAt\":\"$(day $5)\",\"ticketPricePaise\":$6,\"capacity\":$7}"; }

echo "| # Test | Expected | Got | Result | Detail |"; echo "|---|---|---|---|---|"
c=$(req -X POST $B/api/events -H "$A" -H "$H" -d "$(ev ROCK-1 'Rock Night' 'NSCI Dome' concert 3 150000 200)"); ROCK=$(json .event.id)
row "create (admin)" 201 $c "seats=$(json .event.seatsAvailable) version=$(json .event.version) cap/user=$(json .event.maxTicketsPerUser)"
req -X POST $B/api/events -H "$A" -H "$H" -d "$(ev TECH-1 'TechConf' 'Jio Centre' conference 10 500000 50)" >/dev/null
req -X POST $B/api/events -H "$A" -H "$H" -d "$(ev PCT-1 '100% Rock' 'Blue Frog' concert 6 40000 80)" >/dev/null
c=$(req -X POST $B/api/events -H "$U" -H "$H" -d "$(ev X-1 X Y concert 3 1 1)"); row "create as USER" 403 $c "code=$(json .error.code)"
c=$(req -X POST $B/api/events -H "$H" -d "$(ev X-1 X Y concert 3 1 1)"); row "create without token" 401 $c ""
c=$(req -X POST $B/api/events -H "$A" -H "$H" -d "$(ev rock-1 Dup Y concert 3 1 1)"); row "duplicate code (other case)" 409 $c "code=$(json .error.code)"
c=$(req -X POST $B/api/events -H "$A" -H "$H" -d "$(ev OLD-1 Old Y concert -1 1 1)"); row "starts in the past" 400 $c "field=$(json .error.details[0].field)"
c=$(req -X POST $B/api/events -H "$A" -H "$H" -d '{"eventCode":"S-01","name":"x","venue":"y","category":"concert","startsAt":"2031-01-01T00:00:00Z","ticketPricePaise":1,"capacity":5,"seatsAvailable":999}'); row "create with seatsAvailable" 400 $c ""
c=$(req -X POST $B/api/events -H "$A" -H "$H" -d "$(ev OPERA-1 X Y opera 3 1 1)"); row "unknown category" 400 $c ""
c=$(req -X PUT $B/api/events/$ROCK -H "$A" -H "$H" -d '{"name":"Rock Night II","version":1}'); row "update with version 1" 200 $c "version now $(json .event.version)"
c=$(req -X PUT $B/api/events/$ROCK -H "$A" -H "$H" -d '{"name":"Stale","version":1}'); row "update with stale version" 409 $c "code=$(json .error.code)"
c=$(req -X PUT $B/api/events/$ROCK -H "$A" -H "$H" -d '{"capacity":5,"version":2}'); row "update capacity via PUT" 400 $c ""
# two parallel edits on the same version: exactly one wins
for n in A B; do curl -s -o /dev/null -w '%{http_code}\n' -X PUT $B/api/events/$ROCK -H "$A" -H "$H" -d "{\"name\":\"Race $n\",\"version\":2}" & done > "$S/race"; wait
row "2 parallel edits, same version" "200 409" "$(sort "$S/race" | tr -d '\r' | paste -sd' ')" "optimistic lock"
c=$(req -X POST $B/api/events/$ROCK/add-seats -H "$A" -H "$H" -d '{"seats":50}'); row "add 50 seats" 200 $c "seats=$(json .event.seatsAvailable) capacity=$(json .event.capacity)"
c=$(req -X POST $B/api/events/$ROCK/add-seats -H "$A" -H "$H" -d '{"seats":"50"}'); row "add seats as string" 400 $c ""
c=$(req -X POST $B/api/events/$ROCK/add-seats -H "$A" -H "$H" -d '{"seats":99999}'); row "add seats past capacity cap" 400 $c "$(json .error.message)"
c=$(req $B/api/events -H "$U"); row "list (user)" 200 $c "names=$(json '.items.map(e=>e.name).join("; ")')"
c=$(req "$B/api/events?limit=1&page=2" -H "$U"); row "list page 2, limit 1" 200 $c "$(json '.items[0].name') page=$(json .page)"
c=$(req "$B/api/events?limit=500" -H "$U"); row "limit 500" 400 $c ""
c=$(req $B/api/events/not-a-uuid -H "$U"); row "get with bad id" 400 $c ""
c=$(req $B/api/events/00000000-0000-4000-8000-000000000000 -H "$U"); row "get unknown id" 404 $c "code=$(json .error.code)"
c=$(req "$B/api/events/search?q=ROCK" -H "$U"); row "search q=ROCK" 200 $c "$(json '.items.map(e=>e.name).join("; ")')"
c=$(req "$B/api/events/search?q=%25" -H "$U"); row "search q=% is literal" 200 $c "matches=$(json .items.length) (only '100% Rock')"
c=$(req -G "$B/api/events/search" --data-urlencode "q=' OR '1'='1" -H "$U"); row "search SQL injection text" 200 $c "matches=$(json .items.length)"
c=$(req "$B/api/events/search?minPrice=100000&maxPrice=600000&category=conference" -H "$U"); row "search price + category" 200 $c "$(json '.items.map(e=>e.name).join()')"
c=$(req "$B/api/events/search?from=2030-02-01&to=2030-01-01" -H "$U"); row "search from > to" 400 $c ""
c=$(req -X DELETE $B/api/events/$ROCK -H "$A"); row "delete (no bookings)" 204 $c ""
c=$(req $B/api/events/$ROCK -H "$U"); row "get deleted event" 404 $c "soft-deleted"
c=$(req -X POST $B/api/events -H "$A" -H "$H" -d "$(ev ROCK-1 'Rock Again' V concert 4 1 1)"); row "reuse a deleted event's code" 201 $c ""
row "audit log types" "EVENT_CREATED,EVENT_DELETED,EVENT_UPDATED,SEATS_ADDED" "$(psql "SELECT string_agg(DISTINCT type, ',' ORDER BY type) FROM event_log WHERE entity_type='event'")" "one row per change"
echo; echo "**$pass passed, $fail failed**"
