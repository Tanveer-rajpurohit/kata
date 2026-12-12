import type { Metadata } from "next";
import { BookingsView } from "../../../components/bookings/bookings-view";
import { RequireSession } from "../../../components/require-session";

export const metadata: Metadata = { title: "My tickets", robots: { index: false } };

export default function BookingsPage() {
  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-12 px-6 py-12 lg:px-12 lg:py-16">
      <div>
        <h1 className="type-statement">My tickets</h1>
        <p className="mt-4 type-lead">Open a ticket to show its QR at the door, or save it to your phone.</p>
      </div>
      <RequireSession fallback={null}>
        <BookingsView />
      </RequireSession>
    </main>
  );
}
