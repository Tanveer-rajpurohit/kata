"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useEventSearch, useSession } from "../../lib/api/hooks";
import { errorMessage } from "../../lib/api/messages";
import { EVENT_CATEGORIES, type Event, type EventCategory, type Page } from "../../lib/api/types";
import { CATEGORY_LABEL } from "../../lib/categories";
import { useDebounced } from "../../lib/use-debounced";
import { useNow } from "../../lib/use-now";
import { ErrorState } from "../require-session";
import { Select } from "../ui/select";
import { EventGrid } from "./event-grid";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const SEARCH_DEBOUNCE_MS = 300;
const WHEN = [
  { value: "any", label: "Any date" },
  { value: "today", label: "Today" },
  { value: "weekend", label: "This weekend" },
  { value: "week", label: "Next 7 days" },
  { value: "month", label: "Next 30 days" },
] as const;
const PRICE = [
  { value: "any", label: "Any price" },
  { value: "under500", label: "Under ₹500" },
  { value: "mid", label: "₹500 to ₹1,500" },
  { value: "over1500", label: "Over ₹1,500" },
] as const;
const SORT = [
  { value: "soonest", label: "Soonest first" },
  { value: "priceLow", label: "Cheapest first" },
  { value: "priceHigh", label: "Most expensive first" },
  { value: "seats", label: "Most seats left" },
] as const;
type When = (typeof WHEN)[number]["value"];
type Price = (typeof PRICE)[number]["value"];
type Sort = (typeof SORT)[number]["value"];

/** [from, to) in ms for a date filter, in the visitor's local time. */
function windowFor(when: Exclude<When, "any">, now: number): [number, number] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const start = today.getTime();
  if (when === "today") return [now, start + DAY_MS];
  if (when === "weekend") {
    // Saturday 00:00 to Monday 00:00; already inside the weekend, it starts now.
    const day = today.getDay(); // 0 Sunday … 6 Saturday
    const daysToMonday = day === 0 ? 1 : 8 - day;
    const saturday = start + (daysToMonday - 2) * DAY_MS;
    return [Math.max(now, saturday), start + daysToMonday * DAY_MS];
  }
  return [now, now + (when === "week" ? 7 : 30) * DAY_MS];
}

const PAISE = 100;
const priceMatches: Record<Price, (paise: number) => boolean> = {
  any: () => true,
  under500: (p) => p < 500 * PAISE,
  mid: (p) => p >= 500 * PAISE && p <= 1500 * PAISE,
  over1500: (p) => p > 1500 * PAISE,
};

const sorters: Record<Sort, (a: Event, b: Event) => number> = {
  soonest: (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
  priceLow: (a, b) => a.ticketPricePaise - b.ticketPricePaise,
  priceHigh: (a, b) => b.ticketPricePaise - a.ticketPricePaise,
  seats: (a, b) => b.seatsAvailable - a.seatsAvailable,
};

/**
 * Catalogue with search, category, date window and sort.
 * Signed in: filters go to GET /api/events/search, page by page.
 * Visitors: the API only shows them the first page, so filters run over it here.
 */
export function EventsBrowser({ initialPage }: { initialPage: Page<Event> }) {
  const { user, status } = useSession();
  const now = useNow();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<EventCategory | null>(null);
  const [when, setWhen] = useState<When>("any");
  const [sort, setSort] = useState<Sort>("soonest");
  const [price, setPrice] = useState<Price>("any");
  const [isSoldOutHidden, setIsSoldOutHidden] = useState(false);
  const q = useDebounced(query.trim(), SEARCH_DEBOUNCE_MS);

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

  // Rounded to the hour so the search key (and the request) stays put while the page is open.
  const hour = now === null ? null : Math.floor(now / HOUR_MS) * HOUR_MS;
  const serverQuery = useMemo(() => {
    if (!user || hour === null) return null;
    const range = when === "any" ? null : windowFor(when, hour);
    const window = range ? { from: new Date(range[0]).toISOString(), to: new Date(range[1]).toISOString() } : {};
    return { ...(q ? { q } : {}), ...(category ? { category } : {}), ...window };
  }, [user, hour, q, category, when]);
  const search = useEventSearch(serverQuery);

  const visitorMatches = (e: Event) =>
    (!q || `${e.name} ${e.venue}`.toLowerCase().includes(q.toLowerCase())) &&
    (when === "any" || now === null || isWithin(Date.parse(e.startsAt), windowFor(when, now)));
  const visitorBase = initialPage.items.filter(visitorMatches);

  const isVisitor = status !== "authenticated";
  const source = isVisitor ? visitorBase.filter((e) => !category || e.category === category) : (search.data ?? []);
  // Price and sold-out run over what's loaded in both modes; the API has no price filter.
  const visible = source
    .filter((e) => priceMatches[price](e.ticketPricePaise) && (!isSoldOutHidden || e.seatsAvailable > 0))
    .sort(sorters[sort]);
  const isLoading = !isVisitor && search.isLoading;
  const isFiltered = query.trim() !== "" || category !== null || when !== "any" || price !== "any" || isSoldOutHidden;
  const clear = () => {
    setQuery("");
    setCategory(null);
    setWhen("any");
    setPrice("any");
    setIsSoldOutHidden(false);
  };

  return (
    <div className="flex flex-col gap-10">
      {/* Pinned on desktop only: on a phone a pinned filter block would cover half the screen. */}
      <div className="z-30 -mx-6 flex flex-col gap-4 border-b border-line bg-ground px-6 py-4 lg:sticky lg:top-20 lg:-mx-12 lg:px-12">
        <div className="relative">
          <label htmlFor="event-search" className="sr-only">Search events</label>
          <SearchIcon />
          <input
            ref={searchRef}
            id="event-search"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={100}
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

        <div className="flex flex-col gap-3">
          <div role="group" aria-label="Category" className="no-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6 lg:mx-0 lg:px-0" data-lenis-prevent-horizontal>
            {[null, ...EVENT_CATEGORIES].map((c) => (
              <button
                key={c ?? "all"}
                type="button"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
                className="chip inline-flex shrink-0 items-center gap-2 whitespace-nowrap"
              >
                {c ? CATEGORY_LABEL[c] : "All"}
                {isVisitor && <span className="tabular-nums opacity-70">{visitorBase.filter((e) => !c || e.category === c).length}</span>}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
            <Select label="When" isLabelHidden value={when} options={WHEN} onChange={setWhen} className="sm:w-40" />
            <Select label="Price" isLabelHidden value={price} options={PRICE} onChange={setPrice} className="sm:w-44" />
            <Select label="Sort" isLabelHidden value={sort} options={SORT} onChange={setSort} className="sm:w-52" />
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-sm border border-sage px-4 text-sm font-medium has-[:checked]:border-text">
              <input type="checkbox" checked={isSoldOutHidden} onChange={(e) => setIsSoldOutHidden(e.target.checked)} className="size-4 accent-[var(--color-action)]" />
              Hide sold out
            </label>
          </div>
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-4" aria-live="polite">
        <p className="type-meta">
          {isLoading ? "Searching" : `${visible.length}${!isVisitor && search.hasMore ? "+" : ""} ${visible.length === 1 ? "event" : "events"}`}
          {q && !isLoading && <> for <span className="font-semibold text-text">&ldquo;{q}&rdquo;</span></>}
        </p>
        {isFiltered && (
          <button type="button" onClick={clear} className="text-sm font-semibold underline underline-offset-4">Clear filters</button>
        )}
      </div>

      {!isVisitor && search.error && !search.data ? (
        <ErrorState title="Couldn't load events" body={errorMessage(search.error)} onRetry={search.refetch} />
      ) : isLoading ? (
        <GridSkeleton />
      ) : visible.length > 0 ? (
        <>
          <EventGrid events={visible} />
          {!isVisitor && search.hasMore && (
            <div className="flex justify-center">
              <button type="button" onClick={search.fetchMore} disabled={search.isFetchingMore} aria-busy={search.isFetchingMore} className="btn btn-secondary min-w-60">
                {search.isFetchingMore ? "Loading" : "Show more"}
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-md bg-surface p-8">
          <p className="type-heading">{isFiltered ? "Nothing matches that yet." : "No upcoming events"}</p>
          <p className="type-meta">
            {isFiltered ? "Try a different word, another category, or a wider date range." : "New nights are added every week. Check back soon."}
          </p>
          {isFiltered && <button type="button" onClick={clear} className="btn btn-secondary">Show everything</button>}
        </div>
      )}

      {status === "anonymous" && initialPage.items.length >= initialPage.limit && (
        <div className="flex flex-col items-start gap-4 border-t border-line pt-10 sm:flex-row sm:items-center sm:justify-between">
          <p className="type-meta">You&apos;re seeing the next {initialPage.items.length} events. Log in to search everything.</p>
          <Link href="/login?next=/events" className="btn btn-primary">Log in to see more</Link>
        </div>
      )}
    </div>
  );
}

const isWithin = (t: number, [from, to]: [number, number]) => t >= from && t < to;

export function GridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul aria-busy className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="flex flex-col gap-4">
          <div className="aspect-[4/5] animate-pulse rounded-md bg-surface" />
          <div className="h-4 w-1/3 animate-pulse rounded-sm bg-surface" />
          <div className="h-6 w-2/3 animate-pulse rounded-sm bg-surface" />
        </li>
      ))}
    </ul>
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
