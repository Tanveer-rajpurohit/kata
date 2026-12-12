import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DownloadTicketButton } from "../../../../components/tickets/download-ticket-button";
import { QrCode } from "../../../../components/tickets/qr-code";
import { eventPhoto } from "../../../../lib/event-photo";
import { formatTime, formatWeekdayDate } from "../../../../lib/format";
import { CATEGORY_LABEL, findMockBooking, findMockEvent, MOCK_BOOKINGS, MOCK_USER, mockTicketFor } from "../../../../lib/mock-data";

export const metadata: Metadata = { title: "Your ticket", robots: { index: false } };

export function generateStaticParams() {
  return MOCK_BOOKINGS.filter((b) => b.status === "CONFIRMED").map((b) => ({ id: b.id }));
}

/** The ticket itself: what you show at the door, and what you can save to your phone. */
export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const booking = findMockBooking((await params).id);
  const event = booking && findMockEvent(booking.eventId);
  if (!booking || !event || booking.status !== "CONFIRMED") notFound();

  const ticket = mockTicketFor(booking);
  const reference = booking.id.slice(-8).toUpperCase();
  const when = `${formatWeekdayDate(event.startsAt)}, ${formatTime(event.startsAt)}`;
  const admits = `${ticket.tickets} ${ticket.tickets === 1 ? "person" : "people"}`;
  const facts = [
    ["When", when],
    ["Where", event.venue],
    ["Name", MOCK_USER.name],
    ["Admits", admits],
  ] as const;

  return (
    <main className="mx-auto flex max-w-[1080px] flex-col gap-10 px-6 pb-16 pt-6 lg:px-12 lg:pt-10">
      <Link href="/bookings" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-text-muted hover:text-text">
        <span aria-hidden>←</span> My tickets
      </Link>

      <article aria-labelledby="ticket-title" className="animate-ticket-in grid overflow-hidden rounded-lg border border-line lg:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col">
          <div className="relative h-48 lg:h-56">
            <Image src={eventPhoto(event)} alt="" fill priority sizes="(min-width: 1024px) 640px, 100vw" className="object-cover" />
          </div>
          <div className="flex flex-1 flex-col gap-8 p-6 lg:p-10">
            <div>
              <p className="type-eyebrow">{CATEGORY_LABEL[event.category]}</p>
              <h1 id="ticket-title" className="mt-2 type-title">{event.name}</h1>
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
          <QrCode value={ticket.code} label={`Ticket QR code for ${event.name}, admits ${admits}`} className="w-full max-w-60 rounded-md" />
          <p className="font-semibold">Show this at the door</p>
          <p className="text-sm text-jet/70 tabular-nums">Ref {reference} · admits {admits}</p>
        </div>
      </article>

      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-[48ch] type-meta">
          One code for your whole group. It works once: after it&apos;s scanned, it can&apos;t be used again. A screenshot works too.
        </p>
        <DownloadTicketButton
          fileName={`kata-ticket-${reference.toLowerCase()}.png`}
          ticket={{
            code: ticket.code,
            eventName: event.name,
            category: CATEGORY_LABEL[event.category],
            when,
            venue: event.venue,
            holder: MOCK_USER.name,
            admits: ticket.tickets,
            reference,
            photo: eventPhoto(event),
          }}
        />
      </div>
    </main>
  );
}
