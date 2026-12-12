import Link from "next/link";
import { EventGrid } from "../../components/events/event-grid";
import { PhotoStrip } from "../../components/events/photo-strip";
import { Faq } from "../../components/faq";
import { MOCK_EVENTS } from "../../lib/mock-data";
import { jsonLd, SITE_URL } from "../../lib/site";

const STRIP_COUNT = 8;
const HOME_CARDS = 12;

/** Home: a reason to go out, the next twelve nights, then everything else on /events. */
export default function HomePage() {
  const featured = MOCK_EVENTS.slice(0, HOME_CARDS);
  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Upcoming events",
    itemListElement: featured.map((e, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE_URL}/events/${e.id}`, name: e.name })),
  };

  return (
    <main>
      <section className="mx-auto flex max-w-[1280px] flex-col items-center px-6 pb-16 pt-16 text-center lg:px-12 lg:pb-24 lg:pt-28">
        <span aria-hidden className="mb-8 block size-10 rounded-full bg-highlight" />
        <h1 className="max-w-[18ch] type-statement">Find a night out worth leaving the house for.</h1>
        <p className="mt-6 max-w-[44ch] type-lead">
          Concerts, theatre, sports and talks. Hold your seats for five minutes while you decide. Nobody else can take them.
        </p>
        <Link href="/events" className="btn btn-primary mt-10">See what&apos;s on</Link>
      </section>

      <PhotoStrip events={MOCK_EVENTS.slice(0, STRIP_COUNT)} />

      <div className="mx-auto flex max-w-[1280px] flex-col gap-32 px-6 pt-24 lg:px-12 lg:pt-32">
        <section aria-labelledby="upcoming" className="flex flex-col gap-10">
          <div className="flex items-end justify-between gap-6">
            <div>
              <h2 id="upcoming" className="type-title">Upcoming events</h2>
              <p className="mt-2 type-meta">The next twelve nights out</p>
            </div>
            <Link href="/events" className="hidden text-sm font-semibold underline-offset-4 hover:underline sm:inline">
              All {MOCK_EVENTS.length} events →
            </Link>
          </div>
          <EventGrid events={featured} />
          {MOCK_EVENTS.length > HOME_CARDS && (
            <div className="flex justify-center pt-4">
              <Link href="/events" className="btn btn-secondary min-w-60">Show all events</Link>
            </div>
          )}
        </section>
        <Faq />
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(itemList)} />
    </main>
  );
}
