"use client";

import Link from "next/link";
import { useState } from "react";
import type { Event } from "../../lib/api/types";
import { formatPaise, formatTime, formatWeekdayDate } from "../../lib/format";
import { CATEGORY_LABEL } from "../../lib/mock-data";
import { useToast } from "../toast";
import { Dialog } from "../ui/dialog";

const MAX_SEATS_ADDED = 10_000;

type Action = { kind: "seats" | "delete"; event: Event } | null;

export function AdminEventsTable({ initial }: { initial: Event[] }) {
  const notify = useToast();
  const [events, setEvents] = useState(initial);
  const [action, setAction] = useState<Action>(null);
  const [seats, setSeats] = useState(10);
  const close = () => setAction(null);

  const addSeats = (id: string, n: number) =>
    setEvents((list) => list.map((e) => (e.id === id ? { ...e, capacity: e.capacity + n, seatsAvailable: e.seatsAvailable + n } : e)));

  return (
    <>
      {/* Wide table scrolls sideways on phones rather than squashing columns. */}
      <div className="overflow-x-auto border-y border-line" data-lenis-prevent-horizontal>
        <table className="w-full min-w-[840px] text-left">
          <thead className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
            <tr>
              <th scope="col" className="py-3 pr-4">Event</th>
              <th scope="col" className="py-3 pr-4">Date</th>
              <th scope="col" className="py-3 pr-4 text-right">Price</th>
              <th scope="col" className="py-3 pr-4 text-right">Sold</th>
              <th scope="col" className="py-3 pr-4 text-right">Capacity</th>
              <th scope="col" className="py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {events.map((e) => (
              <tr key={e.id} className="transition-colors duration-150 hover:bg-surface">
                <td className="py-4 pr-4">
                  <Link href={`/admin/events/${e.id}/check-in`} className="block font-semibold hover:underline hover:underline-offset-4">{e.name}</Link>
                  <span className="text-sm text-text-muted">{e.eventCode} · {CATEGORY_LABEL[e.category]}</span>
                </td>
                <td className="py-4 pr-4 text-sm tabular-nums">{formatWeekdayDate(e.startsAt)} · {formatTime(e.startsAt)}</td>
                <td className="py-4 pr-4 text-right tabular-nums">{formatPaise(e.ticketPricePaise)}</td>
                <td className="py-4 pr-4 text-right tabular-nums">{e.capacity - e.seatsAvailable}</td>
                <td className="py-4 pr-4 text-right font-semibold tabular-nums">{e.capacity}</td>
                <td className="py-4">
                  <div className="flex justify-end gap-1">
                    <Link href={`/admin/events/${e.id}/check-in`} className="btn min-h-10 px-3 text-sm hover:bg-paper">Scan</Link>
                    <Link href={`/admin/events/${e.id}/edit`} className="btn min-h-10 px-3 text-sm hover:bg-paper">Edit</Link>
                    <button type="button" onClick={() => { setSeats(10); setAction({ kind: "seats", event: e }); }} className="btn min-h-10 px-3 text-sm hover:bg-paper">
                      Add seats
                    </button>
                    <button type="button" onClick={() => setAction({ kind: "delete", event: e })} className="btn min-h-10 px-3 text-sm text-danger hover:bg-paper">
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {action?.kind === "seats" && (
        <Dialog open onClose={close} title="Add seats" description={`${action.event.name} has ${action.event.capacity} seats. Capacity can only go up.`}>
          <form
            className="flex flex-col gap-6"
            onSubmit={(ev) => {
              ev.preventDefault();
              addSeats(action.event.id, seats);
              notify(`Added ${seats} seats to ${action.event.name}`);
              close();
            }}
          >
            <label className="flex flex-col gap-2 text-sm font-semibold">
              Seats to add
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_SEATS_ADDED}
                required
                value={seats}
                onChange={(ev) => setSeats(Math.max(1, Math.min(MAX_SEATS_ADDED, Math.trunc(ev.target.valueAsNumber) || 1)))}
                className="field font-normal tabular-nums"
              />
            </label>
            <p className="text-sm text-text-muted">New capacity: <span className="font-semibold tabular-nums text-text">{action.event.capacity + seats}</span></p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={close} className="btn btn-secondary">Cancel</button>
              <button type="submit" className="btn btn-primary">Add</button>
            </div>
          </form>
        </Dialog>
      )}

      {action?.kind === "delete" && (
        <Dialog
          open
          role="alertdialog"
          onClose={close}
          title="Delete this event?"
          description={`${action.event.name} will be removed. Events with confirmed bookings can't be deleted.`}
        >
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={close} className="btn btn-secondary">Keep it</button>
            <button
              type="button"
              onClick={() => {
                setEvents((list) => list.filter((x) => x.id !== action.event.id));
                notify("Event deleted");
                close();
              }}
              className="btn btn-danger"
            >
              Delete event
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
