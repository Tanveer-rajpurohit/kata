"use client";

import Image from "next/image";
import Link from "next/link";
import { useEvent, useSession } from "../../lib/api/hooks";
import { errorMessage } from "../../lib/api/messages";
import type { Event } from "../../lib/api/types";
import { CATEGORY_LABEL } from "../../lib/categories";
import { eventPhoto } from "../../lib/event-photo";
import { formatPaise, formatTime, formatWeekdayDate } from "../../lib/format";
import { ErrorState, PageSkeleton } from "../require-session";
import { EventBookingPanel } from "./event-booking-panel";

const STEPS = [
  ["Hold", "Your seats are kept for five minutes while you decide. Nobody else can take them."],
  ["Confirm", "Book before the timer ends and the tickets are yours."],
  ["Change your mind", "Cancel any time before the doors open. No questions."],
] as const;

/**
 * Signed in: live details from GET /api/events/:id (seat count included).
 * Visitors: the server-rendered copy from the public list, or a nudge to log in
 * for events beyond it.
 */
export function EventDetail({ id, initial }: { id: string; initial?: Event }) {
  const { status } = useSession();
  const query = useEvent(status === "authenticated" ? id : null, { initialData: initial });
  const event = query.data ?? initial;

  if (!event) {
    if (status === "loading" || query.isLoading) return <PageSkeleton rows={2} />;
    if (status === "anonymous") {
      return (
        <main className="mx-auto max-w-[720px] px-6 py-16 lg:px-12">
          <ErrorState title="Log in to see this event" body="Members can see every event on Kata. It takes a minute to join." />
          <div className="mt-6 flex gap-2">
            <Link href={`/login?next=/events/${id}`} className="btn btn-primary">Log in</Link>
            <Link href="/register" className="btn btn-secondary">Create an account</Link>
          </div>
        </main>
      );
    }
    return (
      <main className="mx-auto max-w-[720px] px-6 py-16 lg:px-12">
        <ErrorState
          title={query.error?.code === "EVENT_NOT_FOUND" || query.error?.code === "VALIDATION_FAILED" ? "This event isn't on Kata" : "Couldn't load this event"}
          body={query.error?.code === "EVENT_NOT_FOUND" ? "It may have been removed. Have a look at what else is on." : errorMessage(query.error)}
          onRetry={query.error?.code === "EVENT_NOT_FOUND" ? undefined : query.refetch}
        />
        <Link href="/events" className="btn btn-secondary mt-6">See all events</Link>
      </main>
    );
  }

  const photo = eventPhoto(event);
  const facts = [
    ["When", `${formatWeekdayDate(event.startsAt)}, ${formatTime(event.startsAt)}`],
    ["Where", event.venue],
    ["Tickets", `${formatPaise(event.ticketPricePaise)} each, up to ${event.maxTicketsPerUser}`],
  ] as const;

  return (
    <main className="mx-auto max-w-[1280px] px-6 pb-32 pt-4 lg:px-12 lg:pb-16 lg:pt-8">
      <nav aria-label="Breadcrumb">
        <Link href="/events" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-text-muted hover:text-text">
          <span aria-hidden>←</span> All events
        </Link>
      </nav>

      <header className="mx-auto mt-8 flex max-w-[880px] flex-col items-center text-center">
        <p className="type-eyebrow">{CATEGORY_LABEL[event.category]} · {formatWeekdayDate(event.startsAt)}</p>
        <h1 className="mt-4 type-statement">{event.name}</h1>
        <p className="mt-4 type-lead">{event.venue}</p>
      </header>

      <div className="relative mt-12 aspect-[16/9] overflow-hidden rounded-lg bg-surface lg:aspect-[21/9]">
        <Image src={photo} alt="" fill priority sizes="(min-width: 1280px) 1184px, 100vw" className="animate-hero-settle object-cover" />
      </div>

      <div className="mt-16 grid gap-12 lg:grid-cols-[1.5fr_1fr] lg:gap-20">
        <div className="flex flex-col gap-16">
          <dl className="grid gap-6 sm:grid-cols-3">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="type-eyebrow">{label}</dt>
                <dd className="mt-2 text-lg font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby="how" className="flex flex-col gap-6">
            <h2 id="how" className="type-heading">How booking works</h2>
            <ol className="grid gap-6 sm:grid-cols-3">
              {STEPS.map(([title, body], i) => (
                <li key={title} className="flex flex-col gap-2 border-t border-jet pt-4">
                  <span className="type-meta">0{i + 1}</span>
                  <span className="font-semibold">{title}</span>
                  <span className="type-meta">{body}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <EventBookingPanel event={event} />
      </div>
    </main>
  );
}
