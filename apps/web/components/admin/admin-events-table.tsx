"use client";

import Link from "next/link";
import { useState } from "react";
import { useAddSeats, useAdminEvents, useDeleteEvent, useEventSearch } from "../../lib/api/hooks";
import { errorMessage } from "../../lib/api/messages";
import { LIMITS, parseAddSeats } from "../../lib/api/schemas";
import { EVENT_CATEGORIES, type Event, type EventCategory } from "../../lib/api/types";
import { formatPaise, formatTime, formatWeekdayDate } from "../../lib/format";
import { CATEGORY_LABEL } from "../../lib/categories";
import { useDebounced } from "../../lib/use-debounced";
import { useToast } from "../toast";
import { ErrorState } from "../require-session";
import { Dialog } from "../ui/dialog";
import { Select } from "../ui/select";

const NEARLY_FULL = 10;
const SEARCH_DEBOUNCE_MS = 300;
const DAY_MS = 86_400_000;
const CATEGORY_OPTIONS = [{ value: "all", label: "All categories" }, ...EVENT_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))] as const;
const WHEN_OPTIONS = [
  { value: "any", label: "Any date" },
  { value: "week", label: "Next 7 days" },
  { value: "month", label: "Next 30 days" },
] as const;
const STOCK_OPTIONS = [
  { value: "all", label: "Any availability" },
  { value: "selling", label: "On sale" },
  { value: "nearly", label: "Nearly sold out" },
  { value: "soldOut", label: "Sold out" },
] as const;
type CategoryFilter = EventCategory | "all";
type WhenFilter = (typeof WHEN_OPTIONS)[number]["value"];
type StockFilter = (typeof STOCK_OPTIONS)[number]["value"];
const stockMatches: Record<StockFilter, (e: Event) => boolean> = {
  all: () => true,
  selling: (e) => e.seatsAvailable > NEARLY_FULL,
  nearly: (e) => e.seatsAvailable > 0 && e.seatsAvailable <= NEARLY_FULL,
  soldOut: (e) => e.seatsAvailable === 0,
};

type Action = { kind: "seats" | "delete"; event: Event } | null;

/** Upcoming events with headline numbers. Figures cover the events loaded so far. */
export function AdminEventsDashboard() {
  const list = useAdminEvents();
  const events = list.data ?? [];
  // The list is paginated soonest-first, so search is how an organiser reaches next month's event.
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim(), SEARCH_DEBOUNCE_MS);
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [when, setWhen] = useState<WhenFilter>("any");
  const [stock, setStock] = useState<StockFilter>("all");
  // Window starts at page load, rounded to the hour so the query key stays stable.
  const [hour] = useState(() => Math.floor(Date.now() / 3_600_000) * 3_600_000);
  const isServerFiltered = q !== "" || category !== "all" || when !== "any";
  const search = useEventSearch(
    isServerFiltered
      ? {
          ...(q ? { q } : {}),
          ...(category !== "all" ? { category } : {}),
          ...(when !== "any" ? { from: new Date(hour).toISOString(), to: new Date(hour + (when === "week" ? 7 : 30) * DAY_MS).toISOString() } : {}),
        }
      : null,
  );
  const shown = isServerFiltered ? search : list;
  const rows = (shown.data ?? []).filter(stockMatches[stock]);
  const isFiltered = isServerFiltered || stock !== "all";
  const clearFilters = () => {
    setQuery("");
    setCategory("all");
    setWhen("any");
    setStock("all");
  };
  const sold = events.reduce((n, e) => n + e.capacity - e.seatsAvailable, 0);
  const revenue = events.reduce((n, e) => n + (e.capacity - e.seatsAvailable) * e.ticketPricePaise, 0);
  const stats = [
    ["Upcoming events", `${events.length}${list.hasMore ? "+" : ""}`],
    ["Tickets sold", sold.toLocaleString("en-IN")],
    ["Ticket sales", formatPaise(revenue)],
    ["Nearly sold out", String(events.filter((e) => e.seatsAvailable <= NEARLY_FULL).length)],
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

      <dl aria-busy={list.isLoading} className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="bg-ground p-6">
            <dt className="type-eyebrow">{label}</dt>
            <dd className="mt-2 font-numeral text-4xl tabular-nums">
              {list.isLoading ? <span className="inline-block h-10 w-20 animate-pulse rounded-sm bg-surface align-middle" /> : value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <label htmlFor="admin-event-search" className="sr-only">Search events</label>
        <input
          id="admin-event-search"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={100}
          placeholder="Search by name, venue or code"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="field h-12 w-full lg:max-w-sm"
        />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
          <Select label="Category" isLabelHidden value={category} options={CATEGORY_OPTIONS} onChange={setCategory} className="lg:w-44" />
          <Select label="When" isLabelHidden value={when} options={WHEN_OPTIONS} onChange={setWhen} className="lg:w-40" />
          <Select label="Availability" isLabelHidden value={stock} options={STOCK_OPTIONS} onChange={setStock} className="lg:w-48" />
        </div>
      </div>

      {shown.error && !shown.data ? (
        <ErrorState title="Couldn't load events" body={errorMessage(shown.error)} onRetry={shown.refetch} />
      ) : shown.isLoading ? (
        <div aria-busy className="flex flex-col gap-2">
          {Array.from({ length: 5 }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-sm bg-surface" />)}
        </div>
      ) : isFiltered && rows.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-md border border-sage p-8">
          <p className="type-heading">{q ? <>No events match &ldquo;{q}&rdquo;</> : "No events match these filters"}</p>
          <button type="button" onClick={clearFilters} className="btn btn-secondary">Clear filters</button>
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-md bg-surface p-8">
          <p className="type-heading">No upcoming events</p>
          <p className="type-meta">Create the first one. It goes on sale as soon as you save it.</p>
          <Link href="/admin/events/new" className="btn btn-primary">New event</Link>
        </div>
      ) : (
        <>
          <AdminEventsTable events={rows} />
          {shown.hasMore && (
            <button type="button" onClick={shown.fetchMore} disabled={shown.isFetchingMore} className="btn btn-secondary self-center">
              {shown.isFetchingMore ? "Loading" : "Show more events"}
            </button>
          )}
        </>
      )}
    </main>
  );
}

function AdminEventsTable({ events }: { events: Event[] }) {
  const notify = useToast();
  const addSeats = useAddSeats();
  const remove = useDeleteEvent();
  const [action, setAction] = useState<Action>(null);
  const [seats, setSeats] = useState(10);
  const [actionError, setActionError] = useState<string>();
  const close = () => {
    setAction(null);
    setActionError(undefined);
  };

  const actionsFor = (e: Event) => (
    <>
      <Link href={`/admin/events/${e.id}/check-in`} className="btn btn-ghost min-h-10 px-3 text-sm">Scan</Link>
      <Link href={`/admin/events/${e.id}/entries`} className="btn btn-ghost min-h-10 px-3 text-sm">Entry log</Link>
      <Link href={`/admin/events/${e.id}/edit`} className="btn btn-ghost min-h-10 px-3 text-sm">Edit</Link>
      <button type="button" onClick={() => { setSeats(10); setAction({ kind: "seats", event: e }); }} className="btn btn-ghost min-h-10 px-3 text-sm">
        Add seats
      </button>
      <button type="button" onClick={() => setAction({ kind: "delete", event: e })} className="btn btn-ghost min-h-10 px-3 text-sm text-danger">
        Delete
      </button>
    </>
  );

  return (
    <>
      {/* Phones: one card per event, everything visible without scrolling sideways. */}
      <ul className="flex flex-col gap-3 md:hidden">
        {events.map((e) => {
          const sold = e.capacity - e.seatsAvailable;
          return (
            <li key={e.id} className="rounded-md border border-line p-4">
              <Link href={`/admin/events/${e.id}/check-in`} className="font-semibold hover:underline hover:underline-offset-4">{e.name}</Link>
              <p className="text-sm text-text-muted">{e.eventCode} · {CATEGORY_LABEL[e.category]}</p>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-text-muted">When</dt>
                  <dd className="font-medium tabular-nums">{formatWeekdayDate(e.startsAt)}, {formatTime(e.startsAt)}</dd>
                </div>
                <div>
                  <dt className="text-text-muted">Price</dt>
                  <dd className="font-medium tabular-nums">{formatPaise(e.ticketPricePaise)}</dd>
                </div>
                <div>
                  <dt className="text-text-muted">Sold</dt>
                  <dd className="font-medium tabular-nums">{sold} / {e.capacity}</dd>
                </div>
              </dl>
              <div className="-mx-3 mt-3 flex flex-wrap gap-1 border-t border-line pt-3">{actionsFor(e)}</div>
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto border-y border-line md:block" data-lenis-prevent-horizontal>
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
              <tr key={e.id} className="group">
                <td className="py-4 pr-4">
                  <Link href={`/admin/events/${e.id}/check-in`} className="block font-semibold hover:underline hover:underline-offset-4">{e.name}</Link>
                  <span className="text-sm text-text-muted">{e.eventCode} · {CATEGORY_LABEL[e.category]}</span>
                </td>
                <td className="py-4 pr-4 text-sm tabular-nums">{formatWeekdayDate(e.startsAt)} · {formatTime(e.startsAt)}</td>
                <td className="py-4 pr-4 text-right tabular-nums">{formatPaise(e.ticketPricePaise)}</td>
                <td className="py-4 pr-4 text-right tabular-nums">{e.capacity - e.seatsAvailable}</td>
                <td className="py-4 pr-4 text-right font-semibold tabular-nums">{e.capacity}</td>
                <td className="py-4">
                  <div className="flex justify-end gap-1">{actionsFor(e)}</div>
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
            onSubmit={async (ev) => {
              ev.preventDefault();
              const parsed = parseAddSeats({ seats });
              if (!parsed.ok) return setActionError(parsed.errors[0]!.message);
              const res = await addSeats.mutate({ id: action.event.id, input: parsed.value });
              if (!res.ok) return setActionError(errorMessage(res.error));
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
                max={LIMITS.capacityMax}
                required
                value={seats}
                onChange={(ev) => setSeats(Math.max(1, Math.min(LIMITS.capacityMax, Math.trunc(ev.target.valueAsNumber) || 1)))}
                className="field font-normal tabular-nums"
              />
            </label>
            {actionError && <p role="alert" className="text-sm font-medium text-danger">{actionError}</p>}
            <p className="text-sm text-text-muted">New capacity: <span className="font-semibold tabular-nums text-text">{action.event.capacity + seats}</span></p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={close} className="btn btn-secondary">Cancel</button>
              <button type="submit" disabled={addSeats.isPending} aria-busy={addSeats.isPending} className="btn btn-primary">
                {addSeats.isPending ? "Adding" : "Add"}
              </button>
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
          {actionError && <p role="alert" className="text-sm font-medium text-danger">{actionError}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={close} className="btn btn-secondary">Keep it</button>
            <button
              type="button"
              disabled={remove.isPending}
              aria-busy={remove.isPending}
              onClick={async () => {
                const res = await remove.mutate(action.event.id);
                if (!res.ok) return setActionError(errorMessage(res.error));
                notify("Event deleted");
                close();
              }}
              className="btn btn-danger"
            >
              {remove.isPending ? "Deleting" : "Delete event"}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
