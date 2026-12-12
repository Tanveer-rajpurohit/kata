import type { Metadata } from "next";
import { EventsBrowser } from "../../../components/events/events-browser";
import { MOCK_EVENTS } from "../../../lib/mock-data";

export const metadata: Metadata = {
  title: "All events",
  description: "Every upcoming concert, play, match and talk on Kata. Search by name or venue, filter by category and date.",
  alternates: { canonical: "/events" },
};

export default function AllEventsPage() {
  return (
    <main className="mx-auto max-w-[1280px] px-6 pb-16 pt-12 lg:px-12 lg:pt-16">
      <h1 className="type-statement">All events</h1>
      <p className="mt-4 mb-8 type-lead">Everything coming up, soonest first.</p>
      <EventsBrowser events={MOCK_EVENTS} />
    </main>
  );
}
