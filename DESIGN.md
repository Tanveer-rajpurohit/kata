# Kata design system

Direction in one line: **the paper ticket, kept calm.** Gallery white, black ink, one sun-yellow
highlight. The only loud object is the ticket itself: notched edges, a perforation, a stub you tear.

Decided 2026-12-12. Code follows this file; change the file on purpose, never drift.

## 1. Brief

- **Product:** Kata, a ticket booking app (Incubyte TDD kata). Browse events, hold seats for 5 minutes,
  confirm, cancel. Admins create events and add seats.
- **Audience:** people buying 1 to 10 tickets for concerts, talks, sports; reviewers grading the kata.
- **Primary job:** find an event and get a confirmed ticket without doubt about seats or time left.
- **First seen:** the events list on desktop, then the ticket on mobile.

## 2. Three ideas (obvious one rejected)

| | Idea | Verdict |
|---|---|---|
| Rejected | Dark neon concert app: black ground, lime pills, photo cards (refs Event Jam, Open Air Pulse) | Every ticket app looks like this; pills everywhere break our slop rules |
| A | **Paper ticket** (material): warm paper ground, stubs with notches and perforation, hold timer as a tearing strip | **Chosen.** Ties the UI to the one object people want; works without photos |
| B | Gallery catalogue (format): big serif titles, numbered list `01 02 03`, lots of white (refs Artium) | Kept as a move: numbered "this week" list. Alone it reads as a museum, not tickets |
| C | Soft dashboard (vernacular): tinted category cards, sidebar app shell (refs Prestiva) | Kept as a move: tinted category tiles. Alone it is generic SaaS |

Swap test: replace the ticket with a plain card and the product loses its face, so the ticket stays the hero.

## 3. Colour: Paper 2 (the one theme)

Decided 2026-12-12 after trying Paper (warm, forest green), White, Calm commerce, Cloud ice and Forest
night. The user picked **Paper 2**: gallery white, neutral black text, black actions, and solar yellow
as the only colour. No green anywhere in UI chrome. Components use **semantic tokens only**.

| Token | Hex | Role | Share |
|---|---|---|---|
| `paper` | `#FFFFFF` | Page ground | 70 to 80% |
| `mist` | `#F4F4F2` | Raised surfaces, input fills, ticket body | 10% |
| `sage` | `#E6E6E3` | Lines, dividers, ticket perforation (name kept from v1; value is neutral grey) | small |
| `stone` | `#8A8A86` | Bars and large fills only, never text | small |
| `moss` | `#666666` | Muted text, meta | text |
| `ink` | `#111111` | Body text | text |
| `jet` | `#111111` | Primary actions, active chip, focus ring, start screen band. Hover `#2B2B2B` | 5 to 10% |
| `sun` | `#F8EFAE` | The one colour: held state, hold timer, `::selection`, wordmark on jet, light start screen | under 5% |
| `clay` | `#9A3B1E` | Errors, destructive buttons, sold out | rare |

Category tints (tiles only): concert `#BCCAB3`, sports `#C9D8F0`, theatre `#E8C9B8`, conference `#E5E5DC`.
These are the API's four categories (`EVENT_CATEGORIES`); add a tint only when the API adds a category.

Measured contrast (`contrast.py`):

| Pair | Ratio | Grade |
|---|---|---|
| ink on paper | 18.88 | AAA |
| white on jet | 18.88 | AAA |
| jet on sun | 16.14 | AAA |
| moss on paper / on mist | 5.74 / 5.21 | AA body |
| clay on paper | 6.96 | AA body |
| stone on paper | 3.47 | UI only |

One ground (paper). Jet is allowed as **one** band per page (start screen or footer). No dark mode in v1.

## 4. Typography

All three are SIL OFL 1.1 on Google Fonts, loaded with `next/font/google` (commercial and web use allowed).

| Role | Family | Use |
|---|---|---|
| Display | **Funnel Display** 500/700 | Page titles, event names, section heads |
| Text and UI | **Figtree** 400/500/600 | Everything else: body, buttons, labels, forms |
| Numerals and wordmark | **DM Serif Display** 400 | Prices, seat counts, the "Kata" wordmark, ticket numbers |

Considered and parked:
- **Relieve**: logo wordmark only (section 10), never for text.
- **Sprat** (OFL, variable width): good, but self-hosting adds a step; revisit if Funnel feels too plain.
- **Space Grotesk**: already the Overdot face; owner rule says do not repeat the last pairing.

Rules: no italics; one family per line; DM Serif only at 24px and above; labels are Figtree 600 caps,
12px, tracking `0.12em`; `tabular-nums` on counters, prices and the timer; sentence case everywhere; no em dashes.

| Token | Family | Size / line height |
|---|---|---|
| `display` | Funnel Display 700 | 48 to 80 / 1.0, tracking -0.03em |
| `h1` | Funnel Display 700 | 32 to 48 / 1.05 |
| `h2` | Funnel Display 500 | 24 / 1.2 |
| `price` | DM Serif Display | 32 to 56 / 1.0 |
| `body-lg` | Figtree 400 | 18 / 1.6 |
| `body` | Figtree 400 | 16 / 1.6 |
| `small` | Figtree 500 | 14 / 1.5 |
| `label` | Figtree 600 caps | 12 / 1.4 |

## 5. Shape, space, depth

- Spacing on the 4/8 scale only: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128.
- Radius (tightened 2026-12-12, user: too round, not serious): `sm 4px` chips, tags, inputs; `md 8px` buttons and cards; `lg 12px` sheets and the start screen. No pills.
  `rounded-full` only for avatars and the timer dot.
- Ticket: two 24px circular notches cut at the stub line (CSS mask), a dashed perforation in `sage`,
  stub width 30%.
- Depth: borders first (`1px mist` on paper). One shadow token for lifted tickets:
  `0 1px 0 #00000010, 0 12px 24px -12px #003A3633`. No glass, no glow.
- Frame inset: 24px mobile, 48px desktop. Content max width 1200px.

## 6. Components

- **Button primary:** jet fill, paper text, 48px tall. Hover: background `#2B2B2B` + 1px translate up.
  Press: translate back, 120ms. Never fades opacity.
- **Button secondary:** paper fill, 1px jet border, jet text. **Danger:** clay.
- **Chip (filter):** 44px, `sm` radius, mist fill; active = jet fill + paper text.
- **Event card:** category tint block with the date in DM Serif, name in Funnel, venue and seats in moss.
- **Ticket:** the signature component (section 7).
- **Inputs:** 48px, mist fill, 1px transparent border (sage on hover). Focus: fill turns paper, 1px jet
  border, no outline ring (the global ring lives in `@layer base` so inputs can drop it).
- **Status tags:** HELD = sun fill + jet text; CONFIRMED = jet fill + paper; CANCELLED/EXPIRED = mist + moss with strike.
- **Empty, loading, error:** every list has all three. Loading uses skeleton tickets, not spinners.

## 7. The one memorable element

**The hold ticket.** When a user holds seats, a ticket slides up with a sun-yellow strip along the
stub that shrinks over 5:00 (server `expiresAt` drives it, never a client guess). Confirm = the stub
gets stamped "CONFIRMED" (rotate -6deg, scale 1.2 to 1, 240ms). Release or expiry = the stub tears off
(translate + rotate on the stub, 320ms). Everything else in the app stays still and quiet.

## 8. Motion

- Feedback 120 to 160ms, ease `cubic-bezier(0.16, 1, 0.3, 1)` (expo out).
- Ticket enter 280ms; stamp 240ms; tear 320ms.
- CSS transitions for UI; the stamp and tear may use GSAP if CSS keyframes get awkward.
- `prefers-reduced-motion`: no translate or rotate; the stamp and status change are instant, timer still counts.

## 9. Layout

```text
desktop 1280
┌──────────────────────────────────────────────────────────┐
│ [Kata]   Events   My tickets            [search] [Log in]│ 72px bar, paper
├──────────────────────────────────────────────────────────┤
│                                                          │ 96px air
│  What's on                       01  Name       12 Dec → │ display left, numbered list right
│  Funnel Display 80                02  Name       14 Dec → │
│                                   03  Name       20 Dec → │
│                                                          │
│ [All] [Concert] [Conference] [Sports] [Theatre]          │ chips
│ ┌─────────┐ ┌─────────┐ ┌─────────┐                      │ 3-col event cards, 24 gap
│ │tint+date│ │         │ │         │                      │
│ └─────────┘ └─────────┘ └─────────┘                      │
├──────────────────────────────────────────────────────────┤
│ jet band: footer with giant cropped "Kata" wordmark   │ the one dark band
└──────────────────────────────────────────────────────────┘
```

Mobile 390: single column, bottom sticky action bar on event detail, ticket full width.

## 9a. Start screen

Two versions, same layout (wordmark top, three-line caps headline, full-width button):
- **Start screen dark:** jet band, wordmark in sun, white button.
- **Start screen light:** sun `#F8EFAE` band, jet wordmark (16.14:1), ink headline, jet button.

## 10. Logo

Wordmark "Kata" in **Relieve** (retro script), chosen by the user 2026-12-12 for the nav logo and the
start screen. Logo only: never body, headings or buttons. Colours: sun on jet (start screen, footer),
jet on paper (nav), jet on sun (light start screen). Component: `apps/web/components/wordmark.tsx`.
Licence: the font's own readme says PERSONAL USE ONLY (demo by Godzillab). So `public/fonts/relieve.ttf`
is gitignored and stays local; clones and deploys fall back to DM Serif Display. Buy a licence before
shipping it publicly.

## 11. Living reference

`/design` in `apps/web` renders every token, type style, component state and the ticket with its
hold, confirm and tear motion. Check changes there first.
