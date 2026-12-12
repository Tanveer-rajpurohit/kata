import type { Metadata } from "next";
import Link from "next/link";
import { AdminEventsTable } from "../../../components/admin/admin-events-table";
import { formatPaise } from "../../../lib/format";
import { MOCK_EVENTS } from "../../../lib/mock-data";

export const metadata: Metadata = { title: "Events · Admin" };

export default function AdminEventsPage() {
  const sold = MOCK_EVENTS.reduce((n, e) => n + e.capacity - e.seatsAvailable, 0);
  const revenue = MOCK_EVENTS.reduce((n, e) => n + (e.capacity - e.seatsAvailable) * e.ticketPricePaise, 0);
  const almostFull = MOCK_EVENTS.filter((e) => e.seatsAvailable <= 10).length;
  const stats = [
    ["Upcoming events", String(MOCK_EVENTS.length)],
    ["Tickets sold", sold.toLocaleString("en-IN")],
    ["Ticket sales", formatPaise(revenue)],
    ["Nearly sold out", String(almostFull)],
  ] as const;

  return (
    <main className="mx-auto flex max-w-[1280px] flex-col gap-12 px-6 py-12 lg:px-12">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="type-title">Events</h1>
          <p className="mt-2 type-meta">Create events, add seats, and scan tickets at the door.</p>
        </div>
        <Link href="/admin/events/new" className="btn btn-primary self-start md:self-auto">New event</Link>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="bg-ground p-6">
            <dt className="type-eyebrow">{label}</dt>
            <dd className="mt-2 font-numeral text-4xl tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <AdminEventsTable initial={MOCK_EVENTS} />
    </main>
  );
}
