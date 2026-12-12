"use client";

import Link from "next/link";
import { useAdminEvents } from "../../lib/api/hooks";
import { errorMessage } from "../../lib/api/messages";
import { formatTime, formatWeekdayDate } from "../../lib/format";
import { ErrorState } from "../require-session";

export function ChooseCheckInEvent() {
  const list = useAdminEvents();
  if (list.error && !list.data) return <ErrorState title="Couldn't load events" body={errorMessage(list.error)} onRetry={list.refetch} />;
  if (list.isLoading) {
    return (
      <div aria-busy className="flex flex-col gap-2">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-sm bg-surface" />)}
      </div>
    );
  }
  const events = list.data ?? [];
  if (events.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-md bg-surface p-8">
        <p className="type-heading">Nothing to scan yet</p>
        <p className="type-meta">Upcoming events show up here once they exist.</p>
        <Link href="/admin/events/new" className="btn btn-primary">New event</Link>
      </div>
    );
  }
  return (
    <ul className="divide-y divide-line border-y border-line">
      {events.map((e) => (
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
  );
}
