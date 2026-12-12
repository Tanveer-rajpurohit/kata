import type { Metadata } from "next";
import { EventDetail } from "../../../../components/events/event-detail";
import { findPublicEvent } from "../../../../lib/api/server";
import { CATEGORY_LABEL } from "../../../../lib/categories";
import { eventPhoto } from "../../../../lib/event-photo";
import { formatPaise, formatTime, formatWeekdayDate } from "../../../../lib/format";
import { jsonLd, SITE_URL } from "../../../../lib/site";

type Params = Promise<{ id: string }>;

export const revalidate = 30;

// GET /api/events/:id needs a login, but upcoming events are on the public
// first page: that is what crawlers and link previews get.
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const event = await findPublicEvent((await params).id);
  if (!event) return { title: "Event", robots: { index: false } };
  const description = `${CATEGORY_LABEL[event.category]} at ${event.venue} on ${formatWeekdayDate(event.startsAt)}, ${formatTime(event.startsAt)}. Tickets from ${formatPaise(event.ticketPricePaise)}.`;
  return {
    title: event.name,
    description,
    alternates: { canonical: `/events/${event.id}` },
    openGraph: { title: event.name, description, type: "website", images: [{ url: eventPhoto(event), width: 1600, alt: event.name }] },
  };
}

export default async function EventPage({ params }: { params: Params }) {
  const { id } = await params;
  const event = await findPublicEvent(id);

  // schema.org/Event: lets search and answer engines show date, place and price.
  const structured = event && {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.name,
    startDate: event.startsAt,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    image: [event.imageUrl ?? `${SITE_URL}${eventPhoto(event)}`],
    location: {
      "@type": "Place",
      name: event.venue.split(",")[0]?.trim(),
      address: { "@type": "PostalAddress", addressLocality: event.venue.split(",")[1]?.trim() ?? event.venue, addressCountry: "IN" },
    },
    offers: {
      "@type": "Offer",
      url: `${SITE_URL}/events/${event.id}`,
      price: (event.ticketPricePaise / 100).toFixed(2),
      priceCurrency: "INR",
      availability: event.seatsAvailable > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
    },
  };

  return (
    <>
      <EventDetail id={id} initial={event} />
      {structured && <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structured)} />}
    </>
  );
}
