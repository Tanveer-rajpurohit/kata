import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EventBookingPanel } from "../../../../components/events/event-booking-panel";
import { eventPhoto } from "../../../../lib/event-photo";
import { formatPaise, formatTime, formatWeekdayDate } from "../../../../lib/format";
import { CATEGORY_LABEL, findMockEvent, MOCK_EVENTS } from "../../../../lib/mock-data";
import { jsonLd, SITE_URL } from "../../../../lib/site";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const event = findMockEvent((await params).id);
  if (!event) return { title: "Event not found" };
  const description = `${CATEGORY_LABEL[event.category]} at ${event.venue} on ${formatWeekdayDate(event.startsAt)}, ${formatTime(event.startsAt)}. Tickets from ${formatPaise(event.ticketPricePaise)}.`;
  return {
    title: event.name,
    description,
    alternates: { canonical: `/events/${event.id}` },
    openGraph: { title: event.name, description, type: "website", images: [{ url: eventPhoto(event), width: 1600, alt: event.name }] },
  };
}

export function generateStaticParams() {
  return MOCK_EVENTS.map((e) => ({ id: e.id }));
}

export default async function EventPage({ params }: { params: Params }) {
  const event = findMockEvent((await params).id);
  if (!event) notFound();

  const [place, city] = event.venue.split(",").map((s) => s.trim());
  const facts = [
    ["When", `${formatWeekdayDate(event.startsAt)}, ${formatTime(event.startsAt)}`],
    ["Where", event.venue],
    ["Tickets", `${formatPaise(event.ticketPricePaise)} each, up to ${event.maxTicketsPerUser}`],
  ] as const;

  // schema.org/Event: lets search and answer engines show date, place and price.
  const structured = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.name,
    startDate: event.startsAt,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    image: [`${SITE_URL}${eventPhoto(event)}`],
    location: { "@type": "Place", name: place, address: { "@type": "PostalAddress", addressLocality: city ?? place, addressCountry: "IN" } },
    offers: {
      "@type": "Offer",
      url: `${SITE_URL}/events/${event.id}`,
      price: (event.ticketPricePaise / 100).toFixed(2),
      priceCurrency: "INR",
      availability: event.seatsAvailable > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
    },
  };

  return (
    <main className="mx-auto max-w-[1280px] px-6 pb-16 pt-4 lg:px-12 lg:pt-8">
      <nav aria-label="Breadcrumb">
        <Link href="/events" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-text-muted hover:text-text">
          <span aria-hidden>←</span> All events
        </Link>
      </nav>

      <header className="mx-auto mt-8 flex max-w-[880px] flex-col items-center text-center">
        <p className="type-eyebrow">{CATEGORY_LABEL[event.category]} · {formatWeekdayDate(event.startsAt)}</p>
        <h1 className="mt-4 type-statement">{event.name}</h1>
        <p className="mt-4 type-lead">{event.venue}</p>
      </header>

      <div className="relative mt-12 aspect-[16/9] overflow-hidden rounded-lg bg-surface lg:aspect-[21/9]">
        <Image src={eventPhoto(event)} alt="" fill priority sizes="(min-width: 1280px) 1184px, 100vw" className="animate-hero-settle object-cover" />
      </div>

      <div className="mt-16 grid gap-12 lg:grid-cols-[1.5fr_1fr] lg:gap-20">
        <div className="flex flex-col gap-16">
          <dl className="grid gap-6 sm:grid-cols-3">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="type-eyebrow">{label}</dt>
                <dd className="mt-2 text-lg font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby="how" className="flex flex-col gap-6">
            <h2 id="how" className="type-heading">How booking works</h2>
            <ol className="grid gap-6 sm:grid-cols-3">
              {[
                ["Hold", "Your seats are kept for five minutes while you decide. Nobody else can take them."],
                ["Confirm", "Book before the timer ends and the tickets are yours."],
                ["Change your mind", "Cancel any time before the doors open. No questions."],
              ].map(([title, body], i) => (
                <li key={title} className="flex flex-col gap-2 border-t border-jet pt-4">
                  <span className="type-meta">0{i + 1}</span>
                  <span className="font-semibold">{title}</span>
                  <span className="type-meta">{body}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <EventBookingPanel event={event} />
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structured)} />
    </main>
  );
}
