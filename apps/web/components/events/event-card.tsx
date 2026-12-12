"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "../../lib/api/hooks";
import type { Event } from "../../lib/api/types";
import { dateParts, formatPaise, formatTime, formatWeekdayDate } from "../../lib/format";
import { eventPhoto } from "../../lib/event-photo";
import { CATEGORY_LABEL } from "../../lib/categories";
import { BookDialog } from "./book-dialog";

// At or below this, "left" turns into a nudge.
const FEW_SEATS = 10;

/** Photo-led card: the picture sells the night, the line below answers when, where and how much. */
export function EventCard({ event, isPriority = false }: { event: Event; isPriority?: boolean }) {
  const [isBooking, setIsBooking] = useState(false);
  const router = useRouter();
  const { status } = useSession();
  const { day, month } = dateParts(event.startsAt);
  const isSoldOut = event.seatsAvailable === 0;
  const isFew = !isSoldOut && event.seatsAvailable <= FEW_SEATS;

  return (
    <article className="group relative flex w-full flex-col gap-4">
      <div className="relative aspect-[4/5] overflow-hidden rounded-md bg-surface">
        <Image
          src={eventPhoto(event)}
          alt=""
          fill
          priority={isPriority}
          sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
          className={`object-cover transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.04] ${isSoldOut ? "grayscale" : ""}`}
        />
        <p className="absolute left-3 top-3 flex flex-col items-center rounded-sm bg-paper px-3 py-2 leading-none">
          <span className="font-numeral text-3xl tabular-nums">{day}</span>
          <span className="mt-1 text-xs font-semibold uppercase tracking-[0.12em]">{month}</span>
        </p>
        {(isFew || isSoldOut) && (
          <p className={`absolute right-3 top-3 rounded-sm px-2 py-1 text-xs font-semibold ${isSoldOut ? "bg-jet text-paper" : "bg-highlight text-jet"}`}>
            {isSoldOut ? "Sold out" : "Almost gone"}
          </p>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1">
        <p className="type-eyebrow">{CATEGORY_LABEL[event.category]} · {event.venue.split(",")[0]}</p>
        <h3 className="type-card">
          {/* Stretched link: the whole card opens the event; Book stays its own target above it. */}
          <Link href={`/events/${event.id}`} className="after:absolute after:inset-0 after:rounded-md">
            {event.name}
          </Link>
        </h3>
        <p className="type-meta">{formatWeekdayDate(event.startsAt)} · {formatTime(event.startsAt)}</p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="tabular-nums">
            <span className="font-semibold">{formatPaise(event.ticketPricePaise)}</span>
            <span className={`ml-2 text-sm ${isFew ? "font-semibold text-danger" : "text-text-muted"}`}>
              {isSoldOut ? "No seats left" : `${event.seatsAvailable} left`}
            </span>
          </p>
          <button
            type="button"
            onClick={() => (status === "anonymous" ? router.push(`/login?next=/events/${event.id}`) : setIsBooking(true))}
            disabled={isSoldOut}
            className="btn btn-primary relative z-10 min-h-11 px-5 text-sm"
          >
            {isSoldOut ? "Sold out" : "Book"}
          </button>
        </div>
      </div>
      {isBooking && <BookDialog event={event} open onClose={() => setIsBooking(false)} />}
    </article>
  );
}
