/**
 * Static demo data shaped exactly like the API responses (lib/api/types.ts),
 * so swapping in real fetches later changes the data source, not the UI.
 * Dates are fixed ISO strings: computing them from Date.now() at import time
 * would differ between server and client render.
 */
import type { Event, EventCategory, MyBooking, Ticket, User } from "./api/types";

type Seed = [name: string, venue: string, category: EventCategory, startsAt: string, pricePaise: number, capacity: number, seatsAvailable: number];

const SEEDS: Seed[] = [
  ["Night frequencies", "Arena 4, Mumbai", "concert", "2026-12-14T14:00:00.000Z", 90_000, 400, 38],
  ["The human lens", "NCPA Experimental, Mumbai", "theatre", "2026-12-15T13:30:00.000Z", 60_000, 120, 64],
  ["Open air pulse", "Mahalaxmi Lawns, Mumbai", "concert", "2026-12-17T12:30:00.000Z", 150_000, 2000, 0],
  ["Build in public", "Jio World Centre, Mumbai", "conference", "2026-12-18T04:30:00.000Z", 250_000, 600, 212],
  ["Derby day", "Wankhede Stadium, Mumbai", "sports", "2026-12-20T10:00:00.000Z", 80_000, 30000, 4100],
  ["Velvet room sessions", "Blue Frog, Mumbai", "concert", "2026-12-20T15:30:00.000Z", 120_000, 250, 9],
  ["Hamlet, retold", "Prithvi Theatre, Mumbai", "theatre", "2026-12-21T13:00:00.000Z", 50_000, 200, 140],
  ["Data at scale", "Bangalore International Centre", "conference", "2026-12-23T04:00:00.000Z", 300_000, 350, 77],
  ["Golden set", "Kitty Su, New Delhi", "concert", "2026-12-24T16:30:00.000Z", 180_000, 500, 312],
  ["City marathon expo", "NSCI Dome, Mumbai", "sports", "2026-12-27T03:30:00.000Z", 40_000, 1500, 980],
  ["Blue hour", "Antisocial, Pune", "concert", "2026-12-27T15:00:00.000Z", 70_000, 300, 160],
  ["The quiet ones", "Ranga Shankara, Bengaluru", "theatre", "2026-12-30T13:30:00.000Z", 45_000, 180, 33],
  ["New year, loud", "Phoenix Arena, Hyderabad", "concert", "2026-12-31T15:30:00.000Z", 220_000, 3000, 1450],
  ["Sunrise half marathon", "Marine Drive, Mumbai", "sports", "2027-01-03T01:00:00.000Z", 60_000, 5000, 2210],
  ["Design systems day", "Taj Lands End, Mumbai", "conference", "2027-01-08T04:00:00.000Z", 350_000, 400, 120],
  ["A doll's house", "Jagriti Theatre, Bengaluru", "theatre", "2027-01-09T13:00:00.000Z", 55_000, 200, 72],
  ["Strings at dusk", "St. Andrew's Auditorium, Mumbai", "concert", "2027-01-10T13:30:00.000Z", 95_000, 600, 410],
  ["Kabaddi league final", "Thyagaraj Stadium, New Delhi", "sports", "2027-01-16T12:00:00.000Z", 50_000, 4500, 1900],
  ["Founders at night", "Bangalore International Centre", "conference", "2027-01-21T13:00:00.000Z", 150_000, 250, 6],
  ["Courtyard jazz", "Kala Ghoda, Mumbai", "concert", "2027-01-24T14:00:00.000Z", 80_000, 350, 140],
];

export const MOCK_EVENTS: Event[] = SEEDS.map(([name, venue, category, startsAt, ticketPricePaise, capacity, seatsAvailable], i) => ({
  id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  eventCode: `KT-${String(101 + i)}`,
  name,
  venue,
  category,
  startsAt,
  ticketPricePaise,
  capacity,
  seatsAvailable,
  maxTicketsPerUser: 10,
  version: 1,
  createdAt: "2026-12-01T06:00:00.000Z",
  updatedAt: "2026-12-01T06:00:00.000Z",
}));

export const findMockEvent = (id: string) => MOCK_EVENTS.find((e) => e.id === id);

export const MOCK_USER: User = {
  id: "00000000-0000-4000-9000-000000000001",
  name: "Asha Rao",
  email: "asha@example.com",
  role: "USER",
  createdAt: "2026-09-04T06:00:00.000Z",
};

const pick = (i: number) => {
  const e = MOCK_EVENTS[i]!;
  return { id: e.id, name: e.name, venue: e.venue, startsAt: e.startsAt };
};

/** One live hold (its expiry is set on the client, see bookings view), the rest history. */
export const MOCK_BOOKINGS: MyBooking[] = [
  { id: "00000000-0000-4000-a000-000000000001", eventId: MOCK_EVENTS[5]!.id, event: pick(5), tickets: 2, unitPricePaise: 120_000, totalPricePaise: 240_000, status: "HELD", expiresAt: null, createdAt: "2026-12-12T06:00:00.000Z", canCancel: false },
  { id: "00000000-0000-4000-a000-000000000002", eventId: MOCK_EVENTS[0]!.id, event: pick(0), tickets: 2, unitPricePaise: 90_000, totalPricePaise: 180_000, status: "CONFIRMED", expiresAt: null, createdAt: "2026-12-08T06:00:00.000Z", canCancel: true },
  { id: "00000000-0000-4000-a000-000000000003", eventId: MOCK_EVENTS[3]!.id, event: pick(3), tickets: 1, unitPricePaise: 250_000, totalPricePaise: 250_000, status: "CONFIRMED", expiresAt: null, createdAt: "2026-12-05T06:00:00.000Z", canCancel: true },
  { id: "00000000-0000-4000-a000-000000000004", eventId: MOCK_EVENTS[6]!.id, event: pick(6), tickets: 3, unitPricePaise: 50_000, totalPricePaise: 150_000, status: "CANCELLED", expiresAt: null, createdAt: "2026-12-02T06:00:00.000Z", canCancel: false },
  { id: "00000000-0000-4000-a000-000000000005", eventId: MOCK_EVENTS[2]!.id, event: pick(2), tickets: 4, unitPricePaise: 150_000, totalPricePaise: 600_000, status: "EXPIRED", expiresAt: null, createdAt: "2026-12-01T06:00:00.000Z", canCancel: false },
];

export const CATEGORY_LABEL: Record<EventCategory, string> = {
  concert: "Concert",
  theatre: "Theatre",
  conference: "Conference",
  sports: "Sports",
};

/**
 * Demo stand-in for GET /api/bookings/:id/ticket. The real code's MAC is made
 * by the API with its secret; this one only has the right shape.
 */
export function mockTicketFor(booking: MyBooking): Ticket {
  let h = 0;
  for (const ch of booking.id) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  const mac = (h.toString(36) + "demoticketmacvalue0000").slice(0, 22);
  return { bookingId: booking.id, code: `KATA1.${booking.id}.${mac}`, tickets: booking.tickets, checkedInAt: null };
}

export const findMockBooking = (id: string) => MOCK_BOOKINGS.find((b) => b.id === id);
