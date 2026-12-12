import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventForm } from "../../../../../components/admin/event-form";
import { findMockEvent, MOCK_EVENTS } from "../../../../../lib/mock-data";

export const metadata: Metadata = { title: "Edit event" };

export function generateStaticParams() {
  return MOCK_EVENTS.map((e) => ({ id: e.id }));
}

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const event = findMockEvent((await params).id);
  if (!event) notFound();
  return (
    <main className="mx-auto flex max-w-[800px] flex-col gap-12 px-6 py-12 lg:px-12 lg:py-16">
      <div>
        <p className="text-sm font-semibold tabular-nums text-text-muted">{event.eventCode}</p>
        <h1 className="mt-2 type-title">Edit event</h1>
      </div>
      <EventForm event={event} />
    </main>
  );
}
