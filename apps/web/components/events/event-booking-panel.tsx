"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "../../lib/api/hooks";
import type { Event } from "../../lib/api/types";
import { formatPaise } from "../../lib/format";
import { BookDialog } from "./book-dialog";

const FEW_SEATS = 10;

/** Desktop: a sticky panel beside the details. Mobile: a bar above the tab bar, in thumb reach. */
export function EventBookingPanel({ event }: { event: Event }) {
  const [isBooking, setIsBooking] = useState(false);
  const { status } = useSession();
  const isSoldOut = event.seatsAvailable === 0;
  const taken = Math.round(((event.capacity - event.seatsAvailable) / event.capacity) * 100);
  const availability = isSoldOut
    ? "Sold out"
    : event.seatsAvailable <= FEW_SEATS
      ? `Only ${event.seatsAvailable} seats left`
      : `${event.seatsAvailable} seats left`;

  // Visitors go to log in and come straight back here.
  const action =
    status === "anonymous" && !isSoldOut ? (
      <Link href={`/login?next=/events/${event.id}`} className="btn btn-primary w-full">Log in to book</Link>
    ) : (
      <button type="button" onClick={() => setIsBooking(true)} disabled={isSoldOut || status === "loading"} className="btn btn-primary w-full">
        {isSoldOut ? "Sold out" : "Book tickets"}
      </button>
    );

  return (
    <>
      <aside className="hidden lg:block">
        <div className="sticky top-28 flex flex-col gap-6 rounded-lg bg-surface p-8">
          <p>
            <span className="type-eyebrow">Tickets from</span>
            <span className="mt-2 block font-numeral text-5xl tabular-nums">{formatPaise(event.ticketPricePaise)}</span>
          </p>
          <div>
            <div className="flex justify-between text-sm">
              <span className={isSoldOut || event.seatsAvailable <= FEW_SEATS ? "font-semibold text-danger" : "text-text-muted"}>{availability}</span>
              <span className="tabular-nums text-text-muted">{taken}% gone</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-sm bg-paper" role="img" aria-label={`${taken}% of seats gone`}>
              <div className="h-full bg-jet" style={{ width: `${taken}%` }} />
            </div>
          </div>
          {action}
          <p className="text-center type-meta">Hold seats for five minutes before you pay.</p>
        </div>
      </aside>

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-ground px-6 py-3 lg:hidden">
        <div className="flex items-center gap-4">
          <p className="shrink-0">
            <span className="block text-xl font-semibold tabular-nums">{formatPaise(event.ticketPricePaise)}</span>
            <span className="text-xs text-text-muted">{availability}</span>
          </p>
          {action}
        </div>
      </div>

      {isBooking && <BookDialog event={event} open onClose={() => setIsBooking(false)} />}
    </>
  );
}
