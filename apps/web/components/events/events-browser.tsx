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
import { EventGrid } from "./event-grid";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const SEARCH_DEBOUNCE_MS = 300;
const WHEN = { any: "Any date", week: "Next 7 days", month: "Next 30 days" } as const;
const SORT = { soonest: "Soonest first", priceLow: "Price, low to high", priceHigh: "Price, high to low" } as const;
type When = keyof typeof WHEN;
type Sort = keyof typeof SORT;
const WHEN_DAYS: Record<Exclude<When, "any">, number> = { week: 7, month: 30 };

const sorters: Record<Sort, (a: Event, b: Event) => number> = {
  soonest: (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
  priceLow: (a, b) => a.ticketPricePaise - b.ticketPricePaise,
  priceHigh: (a, b) => b.ticketPricePaise - a.ticketPricePaise,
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
    const window = when === "any" ? {} : { from: new Date(hour).toISOString(), to: new Date(hour + WHEN_DAYS[when] * DAY_MS).toISOString() };
    return { ...(q ? { q } : {}), ...(category ? { category } : {}), ...window };
  }, [user, hour, q, category, when]);
  const search = useEventSearch(serverQuery);

  const visitorMatches = (e: Event) =>
    (!q || `${e.name} ${e.venue}`.toLowerCase().includes(q.toLowerCase())) &&
    (when === "any" || now === null || Date.parse(e.startsAt) - now <= WHEN_DAYS[when] * DAY_MS);
  const visitorBase = initialPage.items.filter(visitorMatches);

  const isVisitor = status !== "authenticated";
  const source = isVisitor ? visitorBase.filter((e) => !category || e.category === category) : (search.data ?? []);
  const visible = [...source].sort(sorters[sort]);
  const isLoading = !isVisitor && search.isLoading;
  const isFiltered = query.trim() !== "" || category !== null || when !== "any";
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
                {isVisitor && <span className="tabular-nums opacity-70">{visitorBase.filter((e) => !c || e.category === c).length}</span>}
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
