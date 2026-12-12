import Link from "next/link";
import { EventGrid } from "../../components/events/event-grid";
import { PhotoStrip } from "../../components/events/photo-strip";
import { Faq } from "../../components/faq";
import { getPublicEvents } from "../../lib/api/server";
import { jsonLd, SITE_URL } from "../../lib/site";

const STRIP_COUNT = 8;
const HOME_CARDS = 12;

// Rebuilt at most every 30 s (lib/api/server.ts): fresh enough for seat counts, cheap for crawlers.
export const revalidate = 30;

/** Home: a reason to go out, the next twelve nights, then everything else on /events. */
export default async function HomePage() {
  const { items: events } = await getPublicEvents();
  const featured = events.slice(0, HOME_CARDS);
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

      {events.length > 0 && <PhotoStrip events={events.slice(0, STRIP_COUNT)} />}

      <div className="mx-auto flex max-w-[1280px] flex-col gap-32 px-6 pt-24 lg:px-12 lg:pt-32">
        <section aria-labelledby="upcoming" className="flex flex-col gap-10">
          <div className="flex items-end justify-between gap-6">
            <div>
              <h2 id="upcoming" className="type-title">Upcoming events</h2>
              <p className="mt-2 type-meta">The next nights out, soonest first</p>
            </div>
            {events.length > 0 && (
              <Link href="/events" className="hidden text-sm font-semibold underline-offset-4 hover:underline sm:inline">
                All events →
              </Link>
            )}
          </div>
          {featured.length > 0 ? (
            <>
              <EventGrid events={featured} />
              {events.length > HOME_CARDS && (
                <div className="flex justify-center pt-4">
                  <Link href="/events" className="btn btn-secondary min-w-60">Show all events</Link>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-start gap-4 rounded-md bg-surface p-8">
              <p className="type-heading">Nothing on sale right now</p>
              <p className="type-meta">New nights are added every week. Check back soon, or make an account so your tickets are one tap away.</p>
              <Link href="/register" className="btn btn-primary">Create an account</Link>
            </div>
          )}
        </section>
        <Faq />
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(itemList)} />
    </main>
  );
}
