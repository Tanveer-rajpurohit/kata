"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { EVENT_CATEGORIES, type Event, type EventCategory } from "../../lib/api/types";
import { CATEGORY_LABEL } from "../../lib/mock-data";
import { useNow } from "../../lib/use-now";
import { EventGrid } from "./event-grid";

const DAY_MS = 86_400_000;
const WHEN = { any: "Any date", week: "Next 7 days", month: "Next 30 days" } as const;
const SORT = { soonest: "Soonest first", priceLow: "Price, low to high", priceHigh: "Price, high to low" } as const;
type When = keyof typeof WHEN;
type Sort = keyof typeof SORT;
const WHEN_DAYS: Record<Exclude<When, "any">, number> = { week: 7, month: 30 };

/**
 * Full catalogue with search, category, date window and sort. With the API this
 * becomes GET /api/events/search (q, category, from, to); sort stays client-side.
 */
export function EventsBrowser({ events }: { events: Event[] }) {
  const now = useNow();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<EventCategory | null>(null);
  const [when, setWhen] = useState<When>("any");
  const [sort, setSort] = useState<Sort>("soonest");
  const q = useDeferredValue(query.trim().toLowerCase());

  // "/" focuses search, like most catalogue sites; ignored while typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key !== "/" || target?.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const matchesText = (e: Event) => !q || `${e.name} ${e.venue}`.toLowerCase().includes(q);
  const matchesWhen = (e: Event) =>
    when === "any" || now === null || Date.parse(e.startsAt) - now <= WHEN_DAYS[when] * DAY_MS;
  const base = events.filter((e) => matchesText(e) && matchesWhen(e));
  const countFor = (c: EventCategory | null) => base.filter((e) => !c || e.category === c).length;

  const visible = base
    .filter((e) => !category || e.category === category)
    .sort((a, b) =>
      sort === "priceLow"
        ? a.ticketPricePaise - b.ticketPricePaise
        : sort === "priceHigh"
          ? b.ticketPricePaise - a.ticketPricePaise
          : Date.parse(a.startsAt) - Date.parse(b.startsAt),
    );
  const isFiltered = q !== "" || category !== null || when !== "any";
  const clear = () => {
    setQuery("");
    setCategory(null);
    setWhen("any");
  };

  return (
    <div className="flex flex-col gap-10">
      <div className="sticky top-16 z-30 -mx-6 flex flex-col gap-4 border-b border-line bg-ground px-6 py-4 lg:top-20 lg:-mx-12 lg:px-12">
        <div className="relative">
          <label htmlFor="event-search" className="sr-only">Search events</label>
          <SearchIcon />
          <input
            ref={searchRef}
            id="event-search"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            placeholder="Search artists, shows or venues"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="field h-14 w-full pl-12 pr-24 text-lg [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button type="button" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm px-3 py-2 text-sm font-semibold hover:bg-sage">
              Clear
            </button>
          ) : (
            <kbd aria-hidden className="absolute right-4 top-1/2 hidden -translate-y-1/2 rounded-sm border border-sage px-2 py-0.5 text-xs text-text-muted lg:block">/</kbd>
          )}
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div role="group" aria-label="Category" className="-mx-6 flex gap-2 overflow-x-auto px-6 pb-1 lg:mx-0 lg:px-0 lg:pb-0" data-lenis-prevent-horizontal>
            {[null, ...EVENT_CATEGORIES].map((c) => (
              <button
                key={c ?? "all"}
                type="button"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
                className="chip inline-flex shrink-0 items-center gap-2 whitespace-nowrap"
              >
                {c ? CATEGORY_LABEL[c] : "All"}
                <span className="tabular-nums opacity-70">{countFor(c)}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <label className="flex-1 lg:flex-none">
              <span className="sr-only">When</span>
              <select value={when} onChange={(e) => setWhen(e.target.value as When)} className="field select min-h-11 w-full text-sm font-medium lg:w-44">
                {Object.entries(WHEN).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
            </label>
            <label className="flex-1 lg:flex-none">
              <span className="sr-only">Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="field select min-h-11 w-full text-sm font-medium lg:w-52">
                {Object.entries(SORT).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
            </label>
          </div>
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-4" aria-live="polite">
        <p className="type-meta">
          {visible.length} {visible.length === 1 ? "event" : "events"}
          {q && <> for <span className="font-semibold text-text">&ldquo;{query.trim()}&rdquo;</span></>}
        </p>
        {isFiltered && (
          <button type="button" onClick={clear} className="text-sm font-semibold underline underline-offset-4">Clear filters</button>
        )}
      </div>

      {visible.length > 0 ? (
        <EventGrid events={visible} />
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-md bg-surface p-8">
          <p className="type-heading">{events.length === 0 ? "No upcoming events" : "Nothing matches that yet."}</p>
          <p className="type-meta">
            {events.length === 0 ? "New nights are added every week. Check back soon." : "Try a different word, another category, or a wider date range."}
          </p>
          {events.length > 0 && <button type="button" onClick={clear} className="btn btn-secondary">Show everything</button>}
        </div>
      )}
    </div>
  );
}

function SearchIcon() {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-muted">
      <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.8" />
      <path d="m13.5 13.5 3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
