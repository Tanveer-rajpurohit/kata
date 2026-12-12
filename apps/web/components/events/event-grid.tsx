import type { Event } from "../../lib/api/types";
import { EventCard } from "./event-card";

// The first row is above the fold on desktop: load those photos eagerly.
const EAGER_CARDS = 3;

export function EventGrid({ events }: { events: Event[] }) {
  return (
    <ul className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((e, i) => (
        <li key={e.id} className="flex">
          <EventCard event={e} isPriority={i < EAGER_CARDS} />
        </li>
      ))}
    </ul>
  );
}
