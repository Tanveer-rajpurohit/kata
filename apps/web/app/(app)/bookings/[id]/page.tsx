import type { Metadata } from "next";
import { RequireSession } from "../../../../components/require-session";
import { TicketView } from "../../../../components/tickets/ticket-view";

export const metadata: Metadata = { title: "Your ticket", robots: { index: false } };

/** The ticket itself: what you show at the door, and what you can save to your phone. */
export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <RequireSession>
      <TicketView bookingId={id} />
    </RequireSession>
  );
}
