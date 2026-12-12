import type { Metadata } from "next";
import { EventsBrowser } from "../../../components/events/events-browser";
import { getPublicEvents } from "../../../lib/api/server";

export const metadata: Metadata = {
  title: "All events",
  description: "Every upcoming concert, play, match and talk on Kata. Search by name or venue, filter by category and date.",
  alternates: { canonical: "/events" },
};

export const revalidate = 30;

export default async function AllEventsPage() {
  // The public first page renders on the server (fast first paint, crawlable);
  // signed-in visitors then search the whole catalogue from the browser.
  const initialPage = await getPublicEvents();
  return (
    <main className="mx-auto max-w-[1280px] px-6 pb-16 pt-12 lg:px-12 lg:pt-16">
      <h1 className="type-statement">All events</h1>
      <p className="mt-4 mb-8 type-lead">Everything coming up, soonest first.</p>
      <EventsBrowser initialPage={initialPage} />
    </main>
  );
}
