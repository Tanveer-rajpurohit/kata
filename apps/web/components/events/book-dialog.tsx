"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { newIdempotencyKey } from "../../lib/api";
import { useBook, useHold } from "../../lib/api/hooks";
import { errorMessage } from "../../lib/api/messages";
import { parseBookTickets } from "../../lib/api/schemas";
import type { Event } from "../../lib/api/types";
import { formatPaise, formatTime, formatWeekdayDate } from "../../lib/format";
import { useToast } from "../toast";
import { Dialog } from "../ui/dialog";

type Mode = "book" | "hold";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Pick a ticket count, then book now or hold the seats for five minutes. */
export function BookDialog({ event, open, onClose }: { event: Event; open: boolean; onClose: () => void }) {
  const notify = useToast();
  const book = useBook();
  const hold = useHold();
  const maxTickets = Math.max(1, Math.min(event.maxTicketsPerUser, event.seatsAvailable));
  const [tickets, setTickets] = useState(1);
  const ticketsId = useId();
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState<{ message: string; isHoldClash: boolean }>();
  // One key per attempt: a retry after a timeout replays the same booking instead of making a second.
  const attempt = useRef<{ mode: Mode; tickets: number; key: string } | null>(null);

  const clamp = (n: number) => Math.min(maxTickets, Math.max(1, Number.isFinite(n) ? Math.trunc(n) : 1));
  const total = event.ticketPricePaise * tickets;

  const submit = async (mode: Mode) => {
    const parsed = parseBookTickets({ tickets }, maxTickets);
    if (!parsed.ok) return setError({ message: parsed.errors[0]!.message, isHoldClash: false });
    if (attempt.current?.mode !== mode || attempt.current.tickets !== tickets) {
      attempt.current = { mode, tickets, key: newIdempotencyKey() };
    }
    setBusy(mode);
    setError(undefined);
    const input = { eventId: event.id, input: parsed.value, idempotencyKey: attempt.current.key };
    const res = await (mode === "book" ? book : hold).mutate(input);
    setBusy(null);
    if (!res.ok) {
      // Only a lost response is worth replaying with the same key; a real "no" needs a fresh attempt.
      if (res.error.code !== "NETWORK_ERROR") attempt.current = null;
      setError({ message: errorMessage(res.error), isHoldClash: res.error.code === "HOLD_ALREADY_ACTIVE" });
      return;
    }
    attempt.current = null;
    onClose();
    notify(
      mode === "book"
        ? `Booked ${plural(tickets, "ticket", "tickets")} for ${event.name}`
        : `${plural(tickets, "seat", "seats")} held for five minutes. Confirm in My tickets.`,
    );
  };

  return (
    <Dialog open={open} onClose={onClose} title={event.name} description={`${formatWeekdayDate(event.startsAt)} · ${formatTime(event.startsAt)} · ${event.venue}`}>
      <div className="flex items-end justify-between gap-4">
        {/* A <label> wrapping the stepper buttons would bind to the first button, not the input. */}
        <div className="flex flex-col gap-2 text-sm font-semibold">
          <label htmlFor={ticketsId}>Tickets</label>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="One fewer" onClick={() => setTickets((t) => clamp(t - 1))} disabled={tickets <= 1} className="btn btn-secondary size-12 px-0 text-lg">
              −
            </button>
            <input
              id={ticketsId}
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
        </div>
        <p className="text-right">
          <span className="block text-sm text-text-muted">
            {tickets} × {formatPaise(event.ticketPricePaise)}
          </span>
          <span className="font-numeral text-4xl tabular-nums">{formatPaise(total)}</span>
        </p>
      </div>
      <p className="text-sm text-text-muted">Up to {maxTickets} per person. Not sure yet? Hold them for five minutes.</p>
      {error && (
        <p role="alert" className="rounded-sm bg-surface px-4 py-3 text-sm font-medium text-danger">
          {error.message}{" "}
          {error.isHoldClash && <Link href="/bookings" className="font-semibold text-text underline underline-offset-4">Open My tickets</Link>}
        </p>
      )}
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
