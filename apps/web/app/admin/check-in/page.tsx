import type { Metadata } from "next";
import Link from "next/link";
import { formatTime, formatWeekdayDate } from "../../../lib/format";
import { MOCK_EVENTS } from "../../../lib/mock-data";

export const metadata: Metadata = { title: "Scan tickets · Admin" };

/** Pick the event at this door. Scans are checked against it, so a ticket for another night is caught. */
export default function ChooseCheckInEventPage() {
  return (
    <main className="mx-auto flex max-w-[960px] flex-col gap-10 px-6 py-12 lg:px-12">
      <div>
        <h1 className="type-title">Scan tickets</h1>
        <p className="mt-2 type-meta">Choose the event at your door. Tickets for any other event will be flagged.</p>
      </div>
      <ul className="divide-y divide-line border-y border-line">
        {MOCK_EVENTS.map((e) => (
          <li key={e.id}>
            <Link href={`/admin/events/${e.id}/check-in`} className="group flex items-center gap-6 py-4 transition-colors duration-150 hover:bg-surface sm:px-4">
              <span className="w-28 shrink-0 text-sm tabular-nums text-text-muted">
                {formatWeekdayDate(e.startsAt)}
                <br />
                {formatTime(e.startsAt)}
              </span>
              <span className="flex-1">
                <span className="block font-semibold">{e.name}</span>
                <span className="type-meta">{e.venue} · {(e.capacity - e.seatsAvailable).toLocaleString("en-IN")} tickets sold</span>
              </span>
              <span aria-hidden className="transition-transform duration-150 group-hover:translate-x-1">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
