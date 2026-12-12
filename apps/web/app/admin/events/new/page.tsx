import type { Metadata } from "next";
import { EventForm } from "../../../../components/admin/event-form";

export const metadata: Metadata = { title: "New event" };

export default function NewEventPage() {
  return (
    <main className="mx-auto flex max-w-[800px] flex-col gap-12 px-6 py-12 lg:px-12 lg:py-16">
      <h1 className="type-title">New event</h1>
      <EventForm />
    </main>
  );
}
