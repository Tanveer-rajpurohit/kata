import Image from "next/image";
import Link from "next/link";
import type { Event } from "../../lib/api/types";
import { formatDayMonth } from "../../lib/format";
import { eventPhoto } from "../../lib/event-photo";

const HEIGHTS = ["h-72", "h-56", "h-80", "h-64"] as const;

/**
 * A slow sideways drift of what's on soon, staggered heights like a pinboard.
 * The list is rendered twice so the CSS loop has no gap; the copy is hidden from
 * assistive tech and the keyboard. Stops for reduced motion.
 */
export function PhotoStrip({ events }: { events: Event[] }) {
  const row = (isCopy: boolean) =>
    events.map((e, i) => (
      <li key={`${isCopy ? "b" : "a"}-${e.id}`} className="w-56 shrink-0 lg:w-64" aria-hidden={isCopy || undefined}>
        <Link href={`/events/${e.id}`} tabIndex={isCopy ? -1 : undefined} className="group block">
          <div className={`relative overflow-hidden rounded-md bg-surface ${HEIGHTS[i % HEIGHTS.length]}`}>
            <Image src={eventPhoto(e)} alt="" fill sizes="256px" className="object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
          </div>
          <p className="mt-3 text-sm font-semibold">{e.name}</p>
          <p className="type-meta">{formatDayMonth(e.startsAt)} · {e.venue.split(",")[0]}</p>
        </Link>
      </li>
    ));

  return (
    <div className="overflow-hidden" aria-label="Coming up soon" role="region">
      <ul className="animate-strip-drift flex w-max items-end gap-6 px-3">
        {row(false)}
        {row(true)}
      </ul>
    </div>
  );
}
