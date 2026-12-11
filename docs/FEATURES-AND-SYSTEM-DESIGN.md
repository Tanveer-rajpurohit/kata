# Kata - feature and system desing by me

Bee is Incubyte's Claude Code plugin that guides AI-assisted development through a spec-driven TDD workflow. In Claude Code, run these one at a time: [claudepluginhub](https://claudepluginhub.com/plugins/incubyte-bee-bee)

```
/plugin marketplace add incubyte/ai-plugins
/plugin install bee@incubyte-plugins
/bee:sdd
```

## Feature

1. Register and login with JWT
2. List and search events (name, venue, category, date range, price range)
3. Admin: add, update, delete events and add seats
4. Book tickets, view my bookings, cancel a booking

## Required

**Backend**

- [ ]  Register and login with JWT
- [ ]  List and search events (name, venue, category, date range, price range)
- [ ]  Admin: add, update, delete events and add seats
- [ ]  Book tickets, view my bookings, cancel a booking
- [ ]  Real database

**Each event has:** ID, event code, name, venue, category, date and time, price, seats available.

**Rules**

- [ ]  Event code is unique, on both add and update
- [ ]  Tickets are a whole number, at least 1, no more than seats left
- [ ]  A failed booking leaves seats unchanged
- [ ]  Past events can't be booked
- [ ]  Booking stores user, event, tickets, total price at that time, booking time and status
- [ ]  Only the owner can cancel, once, before the event starts; seats return
- [ ]  Invalid requests get clear errors

**Frontend (responsive)**

- [ ]  Register and login forms
- [ ]  Upcoming events with search and filters
- [ ]  Book button with ticket count, disabled if sold out or started
- [ ]  My Bookings with Cancel where allowed
- [ ]  Admin forms

### Extras, in priority order

**Mentioned by Incubyte**

1. Live deployment
2. CI/CD pipeline

## My Side

1. we can show view to like alow admin for any event diff breket base peak each one color like we ahve in any music show selcetion
2. add lock if some book ticket when he go to that section and select number of the tem lock and starstus in procces and wait for 5 mint else we relase it so in 5 mint if payment and not done we can reject it right side some slect and fomr that point he off the screen we can handle it
3. allow for section base number of seat where amdin can selcet and amdin sle how eahc seicotn look we provide that feature in our frontend side
4. any can’t my many ticket we have cap  anythign good one

5. proper rate limting, make systen desing such way it can handel

6. use [.nuclei](https://github.com/Tanveer-rajpurohit/Easy-Draw/tree/main/.nuclei) ,  Playwright for testing with k6 for stres testing

1. use Incubyte's  own TDD tool start with that tool first on remo and write test

## Architecture

Three ways to stop overselling

1: Database only (PostgreSQL) + Redis locks plus Postgres

### Architecture

```
React SPA
   │
Express API (TypeScript)
   ├─ middleware: auth (JWT), roles, rate limit, validation, error handler
   ├─ routes → controllers → services → repositories
   │                │
   │           ports (interfaces)
   │           ├─ CachePort  → RedisCache | NoopCache
   │           └─ ClockPort  → SystemClock | FakeClock (for tests)
   │
PostgreSQL: users, events, bookings, event_log
Redis (optional): cache + rate-limit counters
```