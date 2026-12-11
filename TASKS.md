# Tasks

Deadline: 2026-12-13 22:00 IST. Spec: [docs/SPEC.md](docs/SPEC.md).

## Now
- [ ] Answer open questions Q1 to Q3 in docs/SPEC.md section 2
- [ ] Install Bee plugin and run `/bee:sdd` against docs/SPEC.md
- [ ] Slice 0: platform skeleton + CI

## Day 1 (Dec 11): backend core
- [ ] Slice 1 Register
- [ ] Slice 2 Login + auth middleware
- [ ] Slice 3 Create event
- [ ] Slice 4 List / get events
- [ ] Slice 5 Search
- [ ] Slice 6 Update / delete event
- [ ] Slice 7 Add seats

## Day 2 (Dec 12): booking + frontend
- [ ] Slice 8 Book (concurrency + idempotency tests)
- [ ] Slice 9 My bookings
- [ ] Slice 10 Cancel
- [ ] Slice 11 Frontend core + Playwright

## Day 3 (Dec 13): extras + submit
- [ ] Slice 12 Holds + sweeper
- [ ] Slice 13 Cache / Redis
- [ ] Slice 14 Docker, deploy, k6
- [ ] README, screenshots, test report, My AI Usage, prompts/ export
- [ ] Final `/verify`, submit by 22:00

## Cut line if behind
Drop in this order: Slice 13, the k6 part of Slice 14, Slice 12. Never drop: TDD history, README, prompts/.

## Done
- [x] Read brief, FAQ, JD
- [x] Architecture v2 (docs/ARCHITECTURE.md)
- [x] Spec with slices (docs/SPEC.md)
