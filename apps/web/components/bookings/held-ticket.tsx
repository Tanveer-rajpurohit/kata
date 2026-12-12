"use client";

import type { MyBooking } from "../../lib/api/types";
import { dateParts, formatCountdown, formatPaise, formatTime } from "../../lib/format";
import { useNow } from "../../lib/use-now";

const HOLD_MS = 5 * 60_000;

interface HeldTicketProps {
  booking: MyBooking;
  /** Epoch ms the hold dies at (from booking.expiresAt once wired). */
  expiresAtMs: number | null;
  onConfirm: () => void;
  onRelease: () => void;
}

/** The signature element (DESIGN.md §7): the stub's yellow strip shrinks with the hold. */
export function HeldTicket({ booking, expiresAtMs, onConfirm, onRelease }: HeldTicketProps) {
  const now = useNow();
  const left = now === null || expiresAtMs === null ? HOLD_MS : Math.max(0, expiresAtMs - now);
  const isExpired = left === 0;
  const { day, month } = dateParts(booking.event.startsAt);

  return (
    <section aria-labelledby={`hold-${booking.id}`} className="flex flex-col gap-4">
      <div>
        <div className="ticket animate-ticket-in flex min-h-44 overflow-hidden rounded-md bg-surface">
          <div className="flex flex-1 flex-col justify-between gap-4 p-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">{isExpired ? "Hold expired" : "Held for you"}</p>
              <h2 id={`hold-${booking.id}`} className="mt-2 type-heading">
                {booking.event.name}
              </h2>
              <p className="text-sm text-text-muted">{booking.event.venue}</p>
            </div>
            <dl className="flex gap-8 text-sm">
              <div><dt className="text-text-muted">Doors</dt><dd className="font-semibold tabular-nums">{formatTime(booking.event.startsAt)}</dd></div>
              <div><dt className="text-text-muted">Tickets</dt><dd className="font-semibold tabular-nums">{booking.tickets}</dd></div>
              <div><dt className="text-text-muted">Total</dt><dd className="font-semibold tabular-nums">{formatPaise(booking.totalPricePaise)}</dd></div>
            </dl>
          </div>
          <div className="relative flex w-[30%] flex-col items-center justify-center gap-1 border-l-2 border-dashed border-sage p-4 text-center">
            <span className="font-numeral text-5xl leading-none tabular-nums">{day}</span>
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">{month}</span>
            <span className="mt-3 rounded-sm bg-highlight px-2 py-1 text-sm font-semibold tabular-nums text-jet" aria-live="off">
              {formatCountdown(left)}
            </span>
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-2 origin-left bg-highlight transition-transform duration-1000 ease-linear" style={{ transform: `scaleX(${left / HOLD_MS})` }} />
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <p className="text-sm text-text-muted sm:mr-auto">
          {isExpired ? "The seats went back on sale. Book again to try for them." : "Confirm before the timer ends or the seats go back on sale."}
        </p>
        <button type="button" onClick={onRelease} disabled={isExpired} className="btn btn-secondary">Release</button>
        <button type="button" onClick={onConfirm} disabled={isExpired} className="btn btn-primary">
          Confirm {booking.tickets} {booking.tickets === 1 ? "ticket" : "tickets"}
        </button>
      </div>
    </section>
  );
}
