"use client";

import Link from "next/link";
import { useState } from "react";
import { useCancelBooking, useConfirmHold, useMyBookings, useReleaseHold } from "../../lib/api/hooks";
import { errorMessage } from "../../lib/api/messages";
import type { BookingStatus, MyBooking } from "../../lib/api/types";
import { formatPaise, formatTime, formatWeekdayDate } from "../../lib/format";
import { useToast } from "../toast";
import { Dialog } from "../ui/dialog";
import { ErrorState } from "../require-session";
import { HeldTicket } from "./held-ticket";

const STATUS: Record<BookingStatus, { label: string; className: string }> = {
  HELD: { label: "Held", className: "bg-highlight text-jet" },
  CONFIRMED: { label: "Confirmed", className: "bg-jet text-paper" },
  CANCELLED: { label: "Cancelled", className: "bg-surface text-text-muted line-through" },
  RELEASED: { label: "Released", className: "bg-surface text-text-muted line-through" },
  EXPIRED: { label: "Expired", className: "bg-surface text-text-muted line-through" },
};

export function BookingsView() {
  const notify = useToast();
  const list = useMyBookings(true);
  const confirm = useConfirmHold();
  const release = useReleaseHold();
  const cancel = useCancelBooking();
  const [cancelling, setCancelling] = useState<MyBooking | null>(null);
  const [cancelError, setCancelError] = useState<string>();

  if (list.isLoading) return <BookingsSkeleton />;
  if (list.error && !list.data) {
    return <ErrorState title="Couldn't load your tickets" body={errorMessage(list.error)} onRetry={list.refetch} />;
  }

  const bookings = list.data ?? [];
  const held = bookings.filter((b) => b.status === "HELD");
  const rows = bookings.filter((b) => b.status !== "HELD");

  const closeCancel = () => {
    setCancelling(null);
    setCancelError(undefined);
  };

  return (
    <div className="flex flex-col gap-16">
      {held.map((b) => (
        <HeldTicket
          key={b.id}
          booking={b}
          expiresAtMs={b.expiresAt ? Date.parse(b.expiresAt) : null}
          isBusy={confirm.isPending || release.isPending}
          onExpire={list.refetch}
          onConfirm={async () => {
            const res = await confirm.mutate(b.id);
            notify(res.ok ? `Confirmed ${b.tickets} ${b.tickets === 1 ? "ticket" : "tickets"} for ${b.event.name}` : errorMessage(res.error));
          }}
          onRelease={async () => {
            const res = await release.mutate(b.id);
            notify(res.ok ? "Hold released. The seats are back on sale." : errorMessage(res.error));
          }}
        />
      ))}

      <section aria-labelledby="history" className="flex flex-col gap-6">
        <h2 id="history" className="type-heading">
          Booking history
        </h2>
        {rows.length === 0 ? (
          <div className="flex flex-col items-start gap-4 rounded-md bg-surface p-8">
            <p className="type-heading">No tickets yet.</p>
            <p className="type-meta">When you book, your tickets show up here.</p>
            <Link href="/events" className="btn btn-primary">Find something to do</Link>
          </div>
        ) : (
          // ARIA table on a grid: one markup that stacks as cards on phones and lines up as columns on desktop.
          <div role="table" aria-label="My tickets" className="flex flex-col divide-y divide-line border-y border-line">
            <div role="row" className="hidden grid-cols-[2fr_1fr_80px_1fr_120px_200px] gap-4 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted lg:grid">
              <span role="columnheader">Event</span>
              <span role="columnheader">Date</span>
              <span role="columnheader">Tickets</span>
              <span role="columnheader">Total</span>
              <span role="columnheader">Status</span>
              <span role="columnheader"><span className="sr-only">Actions</span></span>
            </div>
            {rows.map((b) => (
              <div role="row" key={b.id} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 py-4 lg:grid-cols-[2fr_1fr_80px_1fr_120px_200px] lg:items-center">
                <span role="cell" className="col-span-2 lg:col-span-1">
                  <Link href={`/events/${b.eventId}`} className="font-semibold hover:underline hover:underline-offset-4">{b.event.name}</Link>
                  <span className="block text-sm text-text-muted">{b.event.venue}</span>
                </span>
                <span role="cell" className="text-sm tabular-nums text-text-muted lg:text-text">
                  {formatWeekdayDate(b.event.startsAt)} · {formatTime(b.event.startsAt)}
                </span>
                <span role="cell" className="text-sm tabular-nums">{b.tickets} × <span className="lg:hidden">tickets</span></span>
                <span role="cell" className="font-semibold tabular-nums">{formatPaise(b.totalPricePaise)}</span>
                <span role="cell">
                  <span className={`inline-block rounded-sm px-2 py-1 text-xs font-semibold uppercase tracking-[0.12em] ${STATUS[b.status].className}`}>
                    {STATUS[b.status].label}
                  </span>
                </span>
                <span role="cell" className="col-span-2 flex gap-1 lg:col-span-1 lg:justify-end">
                  {b.status === "CONFIRMED" && (
                    <Link href={`/bookings/${b.id}`} className="btn btn-secondary min-h-10 px-4 text-sm">
                      Ticket
                    </Link>
                  )}
                  {b.canCancel && (
                    <button type="button" onClick={() => setCancelling(b)} className="btn min-h-10 px-4 text-sm text-danger hover:bg-surface">
                      Cancel
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
        {list.hasMore && (
          <button type="button" onClick={list.fetchMore} disabled={list.isFetchingMore} className="btn btn-secondary self-center">
            {list.isFetchingMore ? "Loading" : "Show older bookings"}
          </button>
        )}
      </section>

      {cancelling && (
        <Dialog
          open
          role="alertdialog"
          onClose={closeCancel}
          title="Cancel this booking?"
          description={`${cancelling.tickets} tickets for ${cancelling.event.name}. The seats go back on sale and this cannot be undone.`}
        >
          {cancelError && <p role="alert" className="text-sm font-medium text-danger">{cancelError}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={closeCancel} className="btn btn-secondary">Keep it</button>
            <button
              type="button"
              disabled={cancel.isPending}
              aria-busy={cancel.isPending}
              onClick={async () => {
                const res = await cancel.mutate(cancelling.id);
                if (!res.ok) return setCancelError(errorMessage(res.error));
                notify("Booking cancelled. The seats are back on sale.");
                closeCancel();
              }}
              className="btn btn-danger"
            >
              {cancel.isPending ? "Cancelling" : "Yes, cancel"}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function BookingsSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-4">
      <span role="status" className="sr-only">Loading your tickets</span>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-20 animate-pulse rounded-md bg-surface" />
      ))}
    </div>
  );
}
