"use client";

import Link from "next/link";
import { useEntryLog, useEvent } from "../../lib/api/hooks";
import { errorMessage } from "../../lib/api/messages";
import { formatTime, formatWeekdayDate } from "../../lib/format";
import type { Event } from "../../lib/api/types";
import { ErrorState, PageSkeleton } from "../require-session";
import { CheckInScanner } from "./check-in-scanner";
import { EventForm } from "./event-form";

/** Loads one event for an admin page; renders the skeleton, the error, or the page. */
function AdminEventLoader({ id, children }: { id: string; children: (event: Event) => React.ReactNode }) {
  const event = useEvent(id);
  if (event.data) return children(event.data);
  if (event.error) {
    const isMissing = event.error.code === "EVENT_NOT_FOUND" || event.error.code === "VALIDATION_FAILED";
    return (
      <main className="mx-auto flex max-w-[720px] flex-col gap-6 px-6 py-12 lg:px-12">
        <ErrorState
          title={isMissing ? "This event doesn't exist" : "Couldn't load this event"}
          body={isMissing ? "It may have been deleted." : errorMessage(event.error)}
          onRetry={isMissing ? undefined : event.refetch}
        />
        <Link href="/admin/events" className="btn btn-secondary self-start">All events</Link>
      </main>
    );
  }
  return <PageSkeleton rows={2} />;
}

export function AdminCheckInView({ id }: { id: string }) {
  return (
    <AdminEventLoader id={id}>
      {(event) => (
        <main className="mx-auto flex max-w-[1280px] flex-col gap-10 px-6 py-10 lg:px-12">
          <div className="flex flex-col gap-4">
            <Link href="/admin/check-in" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-text-muted hover:text-text">
              <span aria-hidden>←</span> Choose another event
            </Link>
            <div>
              <p className="type-eyebrow">Door check-in · {formatWeekdayDate(event.startsAt)}, {formatTime(event.startsAt)}</p>
              <h1 className="mt-2 type-title">{event.name}</h1>
              <p className="mt-1 type-meta">{event.venue}</p>
            </div>
          </div>
          <CheckInScanner event={event} admittedBefore={0} />
          <Link href={`/admin/events/${event.id}/entries`} className="btn btn-secondary self-start">See who came in</Link>
        </main>
      )}
    </AdminEventLoader>
  );
}

export function AdminEditEventView({ id }: { id: string }) {
  return (
    <AdminEventLoader id={id}>
      {(event) => (
        <main className="mx-auto flex max-w-[800px] flex-col gap-12 px-6 py-12 lg:px-12 lg:py-16">
          <div>
            <p className="text-sm font-semibold tabular-nums text-text-muted">{event.eventCode}</p>
            <h1 className="mt-2 type-title">Edit event</h1>
          </div>
          {/* key: a newer version from the server remounts the form with its values. */}
          <EventForm key={event.version} event={event} />
        </main>
      )}
    </AdminEventLoader>
  );
}

function EntryLog({ eventId }: { eventId: string }) {
  const log = useEntryLog(eventId);
  if (log.error) return <ErrorState title="Couldn't load the entry log" body={errorMessage(log.error)} onRetry={log.refetch} />;
  if (!log.data) return <PageSkeleton rows={3} />;
  const { items, admittedPeople } = log.data;
  return (
    <section aria-labelledby="entry-log" className="flex flex-col gap-6">
      <p id="entry-log" className="type-meta" aria-live="polite">
        <span className="font-display text-4xl font-semibold tabular-nums text-text">{admittedPeople}</span>{" "}
        {admittedPeople === 1 ? "person" : "people"} in, across {items.length} {items.length === 1 ? "booking" : "bookings"}
      </p>
      {items.length === 0 ? (
        <p className="type-meta">Nobody has been scanned in yet. Entries appear here as tickets are scanned.</p>
      ) : (
        <ol className="divide-y divide-line border-y border-line">
          {items.map((e) => (
            <li key={e.ref} className="flex items-center justify-between gap-4 py-4">
              <div className="min-w-0">
                <p className="truncate font-semibold">{e.holderName}</p>
                <p className="text-sm text-text-muted">
                  Ref <span className="font-mono tabular-nums">{e.ref}</span> · {formatTime(e.checkedInAt)}
                </p>
              </div>
              <p className="shrink-0 text-right font-semibold tabular-nums">
                {e.tickets} {e.tickets === 1 ? "person" : "people"}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function AdminEntryLogView({ id }: { id: string }) {
  return (
    <AdminEventLoader id={id}>
      {(event) => (
        <main className="mx-auto flex max-w-[800px] flex-col gap-10 px-6 py-10 lg:px-12">
          <div className="flex flex-col gap-4">
            <Link href="/admin/events" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-text-muted hover:text-text">
              <span aria-hidden>←</span> All events
            </Link>
            <div>
              <p className="type-eyebrow">Entry log · {formatWeekdayDate(event.startsAt)}, {formatTime(event.startsAt)}</p>
              <h1 className="mt-2 type-title">{event.name}</h1>
            </div>
            <Link href={`/admin/events/${event.id}/check-in`} className="btn btn-primary self-start">Scan tickets</Link>
          </div>
          <EntryLog eventId={event.id} />
        </main>
      )}
    </AdminEventLoader>
  );
}
