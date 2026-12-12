import { eventsService } from "./services/events.service";
import type { Event, Page } from "./types";

/** Seconds a server-rendered event list may be reused: seats move, so keep it short. */
const PUBLIC_REVALIDATE_S = 30;
const PUBLIC_LIMIT = 20;

/**
 * The public first page of events, for server components (home, SEO, sitemap).
 * An unreachable API (a build without one running, an outage) gives an empty
 * page, which the UI shows as "nothing on yet" instead of a crash.
 */
export async function getPublicEvents(): Promise<Page<Event>> {
  const empty: Page<Event> = { items: [], page: 1, limit: PUBLIC_LIMIT };
  try {
    const res = await eventsService.list({ page: 1, limit: PUBLIC_LIMIT }, undefined, { revalidate: PUBLIC_REVALIDATE_S });
    return res.ok ? res.data : empty;
  } catch {
    return empty;
  }
}

export async function findPublicEvent(id: string): Promise<Event | undefined> {
  return (await getPublicEvents()).items.find((e) => e.id === id);
}
