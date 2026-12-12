import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckInScanner } from "../../../../../components/admin/check-in-scanner";
import { formatTime, formatWeekdayDate } from "../../../../../lib/format";
import { findMockEvent, MOCK_EVENTS } from "../../../../../lib/mock-data";

export const metadata: Metadata = { title: "Scan tickets · Admin" };

export function generateStaticParams() {
  return MOCK_EVENTS.map((e) => ({ id: e.id }));
}

export default async function CheckInPage({ params }: { params: Promise<{ id: string }> }) {
  const event = findMockEvent((await params).id);
  if (!event) notFound();
  return (
    <main className="mx-auto flex max-w-[1280px] flex-col gap-10 px-6 py-10 lg:px-12">
      <div className="flex flex-col gap-4">
        <Link href="/admin/check-in" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-text-muted hover:text-text">
          <span aria-hidden>←</span> Choose another event
        </Link>
        <div>
          <p className="type-eyebrow">Door check-in · {formatWeekdayDate(event.startsAt)}, {formatTime(event.startsAt)}</p>
          <h1 className="mt-2 type-title">{event.name}</h1>
          <p className="mt-1 type-meta">{event.venue}</p>
        </div>
      </div>
      <CheckInScanner event={event} admittedBefore={0} />
    </main>
  );
}
