"use client";

import { useState } from "react";
import type { Event } from "../../lib/api/types";
import { formatPaise, formatTime, formatWeekdayDate } from "../../lib/format";
import { useToast } from "../toast";
import { Dialog } from "../ui/dialog";

// Demo only: stands in for the API round trip so the busy state is visible.
const DEMO_LATENCY_MS = 700;

type Mode = "book" | "hold";

/** Pick a ticket count, then book now or hold the seats for five minutes. */
export function BookDialog({ event, open, onClose }: { event: Event; open: boolean; onClose: () => void }) {
  const notify = useToast();
  const maxTickets = Math.min(event.maxTicketsPerUser, event.seatsAvailable);
  const [tickets, setTickets] = useState(1);
  const [busy, setBusy] = useState<Mode | null>(null);

  const clamp = (n: number) => Math.min(maxTickets, Math.max(1, Number.isFinite(n) ? Math.trunc(n) : 1));
  const total = event.ticketPricePaise * tickets;

  const submit = (mode: Mode) => {
    setBusy(mode);
    setTimeout(() => {
      setBusy(null);
      onClose();
      notify(mode === "book" ? `Booked ${tickets} ${tickets === 1 ? "ticket" : "tickets"} for ${event.name}` : `${tickets} ${tickets === 1 ? "seat" : "seats"} held for five minutes. Confirm in My tickets.`);
    }, DEMO_LATENCY_MS);
  };

  return (
    <Dialog open={open} onClose={onClose} title={event.name} description={`${formatWeekdayDate(event.startsAt)} · ${formatTime(event.startsAt)} · ${event.venue}`}>
      <div className="flex items-end justify-between gap-4">
        <label className="flex flex-col gap-2 text-sm font-semibold">
          Tickets
          <div className="flex items-center gap-2">
            <button type="button" aria-label="One fewer" onClick={() => setTickets((t) => clamp(t - 1))} disabled={tickets <= 1} className="btn btn-secondary size-12 px-0 text-lg">
              −
            </button>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={maxTickets}
              value={tickets}
              onChange={(e) => setTickets(clamp(e.target.valueAsNumber))}
              className="field w-16 text-center tabular-nums"
            />
            <button type="button" aria-label="One more" onClick={() => setTickets((t) => clamp(t + 1))} disabled={tickets >= maxTickets} className="btn btn-secondary size-12 px-0 text-lg">
              +
            </button>
          </div>
        </label>
        <p className="text-right">
          <span className="block text-sm text-text-muted">
            {tickets} × {formatPaise(event.ticketPricePaise)}
          </span>
          <span className="font-numeral text-4xl tabular-nums">{formatPaise(total)}</span>
        </p>
      </div>
      <p className="text-sm text-text-muted">Up to {maxTickets} per person. Not sure yet? Hold them for five minutes.</p>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => submit("book")} disabled={busy !== null} aria-busy={busy === "book"} className="btn btn-primary w-full">
          {busy === "book" ? "Booking" : "Confirm booking"}
        </button>
        <button type="button" onClick={() => submit("hold")} disabled={busy !== null} aria-busy={busy === "hold"} className="btn btn-secondary w-full">
          {busy === "hold" ? "Holding" : "Hold for 5 minutes"}
        </button>
      </div>
    </Dialog>
  );
}
