import type { Metadata } from "next";
import { ChooseCheckInEvent } from "../../../components/admin/choose-check-in-event";

export const metadata: Metadata = { title: "Scan tickets · Admin" };

/** Pick the event at this door. Scans are checked against it, so a ticket for another night is caught. */
export default function ChooseCheckInEventPage() {
  return (
    <main className="mx-auto flex max-w-[960px] flex-col gap-10 px-6 py-12 lg:px-12">
      <div>
        <h1 className="type-title">Scan tickets</h1>
        <p className="mt-2 type-meta">Choose the event at your door. Tickets for any other event will be flagged.</p>
      </div>
      <ChooseCheckInEvent />
    </main>
  );
}
