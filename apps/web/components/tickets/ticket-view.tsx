"use client";

import Image from "next/image";
import Link from "next/link";
import { useEvent, useTicket } from "../../lib/api/hooks";
import { errorMessage } from "../../lib/api/messages";
import { CATEGORY_LABEL } from "../../lib/categories";
import { eventPhoto } from "../../lib/event-photo";
import { formatTime, formatWeekdayDate } from "../../lib/format";
import { ErrorState, PageSkeleton } from "../require-session";
import { DownloadTicketButton } from "./download-ticket-button";
import { QrCode } from "./qr-code";

export function TicketView({ bookingId }: { bookingId: string }) {
  const ticket = useTicket(bookingId);
  const event = useEvent(ticket.data?.eventId ?? null);

  const back = (
    <Link href="/bookings" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-text-muted hover:text-text">
      <span aria-hidden>←</span> My tickets
    </Link>
  );

  const error = ticket.error ?? event.error;
  if (error && (!ticket.data || !event.data)) {
    const isMissing = error.code === "BOOKING_NOT_FOUND" || error.code === "VALIDATION_FAILED";
    return (
      <main className="mx-auto flex max-w-[720px] flex-col gap-6 px-6 py-12 lg:px-12">
        {back}
        <ErrorState
          title={isMissing ? "No ticket here" : "Couldn't open this ticket"}
          body={isMissing ? "This booking isn't on your account." : errorMessage(error)}
          onRetry={isMissing || error.code === "TICKET_NOT_AVAILABLE" ? undefined : () => (ticket.error ? ticket.refetch() : event.refetch())}
        />
      </main>
    );
  }
  if (!ticket.data || !event.data) return <PageSkeleton rows={2} />;

  const t = ticket.data;
  const e = event.data;
  const reference = t.bookingId.slice(-8).toUpperCase();
  const when = `${formatWeekdayDate(e.startsAt)}, ${formatTime(e.startsAt)}`;
  const admits = `${t.tickets} ${t.tickets === 1 ? "person" : "people"}`;
  const facts = [
    ["When", when],
    ["Where", e.venue],
    ["Name", t.holderName],
    ["Admits", admits],
  ] as const;

  return (
    <main className="mx-auto flex max-w-[1080px] flex-col gap-10 px-6 pb-16 pt-6 lg:px-12 lg:pt-10">
      {back}

      <article aria-labelledby="ticket-title" className="animate-ticket-in grid overflow-hidden rounded-lg border border-line lg:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col">
          <div className="relative h-48 lg:h-56">
            <Image src={eventPhoto(e)} alt="" fill priority sizes="(min-width: 1024px) 640px, 100vw" className="object-cover" />
          </div>
          <div className="flex flex-1 flex-col gap-8 p-6 lg:p-10">
            <div>
              <p className="type-eyebrow">{CATEGORY_LABEL[e.category]}</p>
              <h1 id="ticket-title" className="mt-2 type-title">{e.name}</h1>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-6">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="type-eyebrow">{label}</dt>
                  <dd className="mt-1 font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* The stub: perforated edge, sun-yellow, the QR. */}
        <div className="relative flex flex-col items-center justify-center gap-4 border-t-2 border-dashed border-jet bg-highlight p-8 text-center lg:border-l-2 lg:border-t-0">
          <QrCode value={t.code} label={`Ticket QR code for ${e.name}, admits ${admits}`} className="w-full max-w-60 rounded-md" />
          <p className="font-semibold">Show this at the door</p>
          <p className="text-sm text-jet/70 tabular-nums">Ref {reference} · admits {admits}</p>
          {t.checkedInAt && <p className="text-sm font-semibold tabular-nums">First scanned at {formatTime(t.checkedInAt)}</p>}
        </div>
      </article>

      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-[48ch] type-meta">
          One code for your whole group. Stepping out? It still works when you come back in. A screenshot works too.
        </p>
        <DownloadTicketButton
          fileName={`kata-ticket-${reference.toLowerCase()}.png`}
          ticket={{
            code: t.code,
            eventName: e.name,
            category: CATEGORY_LABEL[e.category],
            when,
            venue: e.venue,
            holder: t.holderName,
            admits: t.tickets,
            reference,
            photo: eventPhoto(e),
          }}
        />
      </div>
    </main>
  );
}
